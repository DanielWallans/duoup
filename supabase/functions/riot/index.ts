// Edge Function "riot": única parte do DuoUp que conversa com a API da Riot.
// A chave da Riot fica guardada como segredo no Supabase (RIOT_API_KEY) e nunca vai para o navegador.
//
// Ações (POST com JSON { action, ... } e o token do usuário logado no header Authorization):
//   start  { gameName, tagLine }  -> encontra a conta e pede para trocar o ícone de invocador
//   verify                        -> confere o ícone; se bater, vincula a conta ao perfil e sincroniza
//   sync                          -> atualiza elo, maestrias e últimas partidas
//   unlink                        -> desvincula a conta
//   delete_account                -> exclui a conta do DuoUp e todos os dados dela

import { createClient } from 'npm:@supabase/supabase-js@2';

const RIOT_KEY = Deno.env.get('RIOT_API_KEY') ?? '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE_ROLE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Brasil: plataforma br1, roteamento regional "americas"
const PLATFORM = 'br1';
const REGION = 'americas';

const RANKED_SOLO = 420;
const RANKED_FLEX = 440;
const RECENT_MATCHES = 10;
const SYNC_COOLDOWN_MS = 2 * 60 * 1000;

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ---------------------------------------------------------------- Riot
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function riot(host: string, path: string, attempt = 0): Promise<any> {
  const res = await fetch(`https://${host}.api.riotgames.com${path}`, { headers: { 'X-Riot-Token': RIOT_KEY } });
  // Limite por segundo estourado: espera o que a Riot pedir (até 3 s) e tenta de novo
  if (res.status === 429 && attempt < 2) {
    const wait = Math.min(3, Number(res.headers.get('Retry-After')) || 1);
    await sleep(wait * 1000);
    return riot(host, path, attempt + 1);
  }
  if (res.status === 404) return null;
  if (res.status === 401 || res.status === 403) throw new HttpError(502, 'A chave da Riot expirou ou é inválida. Gere uma nova no portal da Riot.');
  if (res.status === 429) throw new HttpError(429, 'Muitas consultas à Riot agora. Tente de novo em um minuto.');
  if (!res.ok) throw new HttpError(502, `A Riot respondeu com erro ${res.status}.`);
  return res.json();
}

const getAccount = (gameName: string, tagLine: string) =>
  riot(REGION, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`);
const getSummoner = (puuid: string) => riot(PLATFORM, `/lol/summoner/v4/summoners/by-puuid/${puuid}`);

// Nome dos campeões pelo Data Dragon (cacheado enquanto a função estiver quente)
let champCache: { version: string; byKey: Record<string, { id: string; name: string }> } | null = null;
async function champions() {
  if (champCache) return champCache;
  const versions = await (await fetch('https://ddragon.leagueoflegends.com/api/versions.json')).json();
  const version = versions[0];
  const data = await (await fetch(`https://ddragon.leagueoflegends.com/cdn/${version}/data/pt_BR/champion.json`)).json();
  const byKey: Record<string, { id: string; name: string }> = {};
  for (const c of Object.values<any>(data.data)) byKey[c.key] = { id: c.id, name: c.name };
  champCache = { version, byKey };
  return champCache;
}

const mapRank = (e: any) => e && { tier: e.tier, rank: e.rank, lp: e.leaguePoints, wins: e.wins, losses: e.losses };

async function collectRiotData(puuid: string) {
  const [summoner, leagues, mastery, rankedIds, allIds, champs] = await Promise.all([
    getSummoner(puuid),
    riot(PLATFORM, `/lol/league/v4/entries/by-puuid/${puuid}`),
    riot(PLATFORM, `/lol/champion-mastery/v4/champion-masteries/by-puuid/${puuid}`),
    riot(REGION, `/lol/match/v5/matches/by-puuid/${puuid}/ids?type=ranked&count=${RECENT_MATCHES}`),
    // histórico do perfil: qualquer fila (Clash, normal, ARAM...)
    riot(REGION, `/lol/match/v5/matches/by-puuid/${puuid}/ids?count=${RECENT_MATCHES}`),
    champions(),
  ]);

  const solo = (leagues ?? []).find((l: any) => l.queueType === 'RANKED_SOLO_5x5');
  const flex = (leagues ?? []).find((l: any) => l.queueType === 'RANKED_FLEX_SR');

  // Mesmo critério do cliente do LoL: nível de maestria maior primeiro;
  // no empate, o campeão jogado mais recentemente; depois, mais pontos.
  const ranked = [...(mastery ?? [])].sort((a: any, b: any) =>
    (b.championLevel - a.championLevel) ||
    ((b.lastPlayTime ?? 0) - (a.lastPlayTime ?? 0)) ||
    (b.championPoints - a.championPoints)
  ).slice(0, 3);

  const topMastery = ranked.map((m: any) => {
    const c = champs.byKey[String(m.championId)] ?? { id: 'Unknown', name: 'Desconhecido' };
    return {
      name: c.name,
      masteryLevel: m.championLevel,
      masteryPoints: m.championPoints,
      iconUrl: `https://ddragon.leagueoflegends.com/cdn/${champs.version}/img/champion/${c.id}.png`,
      splashUrl: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${c.id}_0.jpg`,
    };
  });

  // Sequência (usada na fila) vem só das ranqueadas; o histórico mostra todas as filas.
  // As duas listas costumam se repetir, então cada partida é buscada uma vez só.
  // A chave aceita 20 consultas por segundo: busca em lotes de 5 com uma pausa entre eles,
  // e no máximo 4 ranqueadas a mais além das 10 do histórico.
  const extraRanked = (rankedIds ?? []).filter((id: string) => !(allIds ?? []).includes(id)).slice(0, 4);
  const ids = [...(allIds ?? []), ...extraRanked];
  const fetched: any[] = [];
  for (let i = 0; i < ids.length; i += 5) {
    if (i) await sleep(350);
    fetched.push(...await Promise.all(ids.slice(i, i + 5).map((id: string) => riot(REGION, `/lol/match/v5/matches/${id}`))));
  }
  const matches = fetched.filter(Boolean).sort((a: any, b: any) => (b.info?.gameStartTimestamp ?? 0) - (a.info?.gameStartTimestamp ?? 0));
  const allSet = new Set(allIds ?? []);
  console.log("sync: filas recebidas", matches.map((m: any) => `${m.metadata?.matchId}:${m.info?.queueId}`).join(" "));
  const results: string[] = [];
  const history: any[] = []; // histórico exibido no perfil
  for (const m of matches) {
    const me = m.info?.participants?.find((p: any) => p.puuid === puuid);
    if (!me) continue;
    const remake = !!me.gameEndedInEarlySurrender;
    const isRanked = [RANKED_SOLO, RANKED_FLEX].includes(m.info.queueId);
    if (isRanked && !remake) results.push(me.win ? 'W' : 'L');
    if (!allSet.has(m.metadata?.matchId)) continue; // ranqueada antiga: conta só para a sequência
    const c = champs.byKey[String(me.championId)] ?? { id: me.championName, name: me.championName };
    const sameTeam = (p: any) => (me.playerSubteamId ? p.playerSubteamId === me.playerSubteamId : p.teamId === me.teamId); // Arena usa subtimes
    const team = m.info.participants.filter(sameTeam);
    const teamKills = team.reduce((a: number, p: any) => a + (p.kills ?? 0), 0);
    history.push({
      id: m.metadata?.matchId,
      queue: m.info.queueId,
      result: remake ? 'R' : me.win ? 'W' : 'L',
      champion: c.name,
      championIcon: `https://ddragon.leagueoflegends.com/cdn/${champs.version}/img/champion/${c.id}.png`,
      role: me.teamPosition || null,
      kills: me.kills, deaths: me.deaths, assists: me.assists,
      cs: (me.totalMinionsKilled ?? 0) + (me.neutralMinionsKilled ?? 0),
      killParticipation: teamKills ? Math.round(((me.kills + me.assists) / teamKills) * 100) : 0,
      duration: m.info.gameDuration,
      endedAt: m.info.gameEndTimestamp ?? (m.info.gameStartTimestamp + m.info.gameDuration * 1000),
    });
  }
  let streak = 0;
  for (const r of results) { if (r === results[0]) streak++; else break; }

  return {
    profile_icon_id: summoner?.profileIconId ?? null,
    summoner_level: summoner?.summonerLevel ?? null,
    rank_solo: mapRank(solo),
    rank_flex: mapRank(flex),
    top_mastery: topMastery,
    recent_form: { results, streak, streakType: results[0] ?? null, matches: history },
    riot_synced_at: new Date().toISOString(),
  };
}

// ---------------------------------------------------------------- handler
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    if (!RIOT_KEY) throw new HttpError(500, 'RIOT_API_KEY não configurada no Supabase.');

    // Quem está chamando? (o token vem do supabase-js no navegador)
    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const token = (req.headers.get('Authorization') ?? '').replace('Bearer ', '');
    const { data: auth } = await admin.auth.getUser(token);
    const userId = auth?.user?.id;
    if (!userId) throw new HttpError(401, 'Entre na sua conta para continuar.');

    const body = await req.json().catch(() => ({}));
    const action = body.action;

    if (action === 'start') {
      // O cliente do LoL copia o Riot ID com caracteres invisíveis (marcas de direção, espaço sem quebra)
      const clean = (s: unknown) =>
        String(s ?? '')
          .replace(/[​-‏‪-‮⁠-⁩﻿]/g, '')
          .replace(/[ 　]/g, ' ')
          .replace(/\s+/g, ' ')
          .trim();
      const gameName = clean(body.gameName);
      const tagLine = clean(body.tagLine).replace(/^#/, '').replace(/\s/g, '');
      if (!gameName || !tagLine) throw new HttpError(400, 'Informe o nome e a tag, por exemplo Faker#KR1.');

      const account = await getAccount(gameName, tagLine);
      if (!account) throw new HttpError(404, `Não achamos ${gameName}#${tagLine}. Confira o nome e a tag no cliente do LoL.`);
      const summoner = await getSummoner(account.puuid);
      if (!summoner) throw new HttpError(404, 'Essa conta Riot não tem perfil de LoL no servidor BR.');

      const { data: taken } = await admin.from('profiles').select('id').eq('riot_puuid', account.puuid).neq('id', userId).maybeSingle();
      if (taken) throw new HttpError(409, 'Essa conta Riot já está vinculada a outro perfil do DuoUp.');

      // um ícone gratuito (0 a 28) diferente do atual
      let icon = Math.floor(Math.random() * 29);
      if (icon === summoner.profileIconId) icon = (icon + 1) % 29;

      const { error } = await admin.from('riot_link_requests').upsert({
        user_id: userId,
        puuid: account.puuid,
        game_name: account.gameName,
        tag_line: account.tagLine,
        platform: PLATFORM,
        expected_icon: icon,
        created_at: new Date().toISOString(),
      });
      if (error) throw error;

      return json({ gameName: account.gameName, tagLine: account.tagLine, expectedIcon: icon, currentIcon: summoner.profileIconId });
    }

    if (action === 'verify') {
      const { data: reqRow } = await admin.from('riot_link_requests').select('*').eq('user_id', userId).maybeSingle();
      if (!reqRow) throw new HttpError(400, 'Comece informando sua conta Riot.');
      if (Date.now() - new Date(reqRow.created_at).getTime() > 30 * 60 * 1000) {
        await admin.from('riot_link_requests').delete().eq('user_id', userId);
        throw new HttpError(410, 'O pedido expirou. Comece de novo.');
      }
      const summoner = await getSummoner(reqRow.puuid);
      if (summoner?.profileIconId !== reqRow.expected_icon) {
        // devolve o ícone que a Riot vê agora, para o site mostrar lado a lado com o pedido
        return json({
          error: 'A Riot ainda vê outro ícone. A API pode levar alguns minutos para atualizar depois da troca.',
          currentIcon: summoner?.profileIconId ?? null,
          expectedIcon: reqRow.expected_icon,
        }, 409);
      }

      const data = await collectRiotData(reqRow.puuid);
      const { error } = await admin.from('profiles').update({
        ...data,
        riot_puuid: reqRow.puuid,
        riot_game_name: reqRow.game_name,
        riot_tag_line: reqRow.tag_line,
        riot_platform: reqRow.platform,
        riot_verified: true,
      }).eq('id', userId);
      if (error) throw error;
      await admin.from('riot_link_requests').delete().eq('user_id', userId);
      return json({ linked: true });
    }

    if (action === 'sync') {
      const { data: profile } = await admin.from('profiles')
        .select('riot_puuid, riot_verified, riot_synced_at, riot_game_name, riot_tag_line').eq('id', userId).single();
      if (!profile?.riot_verified || !profile.riot_puuid) throw new HttpError(400, 'Vincule sua conta Riot primeiro.');
      if (profile.riot_synced_at && Date.now() - new Date(profile.riot_synced_at).getTime() < SYNC_COOLDOWN_MS) {
        throw new HttpError(429, 'Dados atualizados há pouco. Espere dois minutos para atualizar de novo.');
      }
      // O PUUID é criptografado por chave de API: se a chave mudou, o salvo não vale mais.
      // Por isso buscamos o PUUID atual pelo Riot ID antes de consultar o resto.
      let puuid = profile.riot_puuid;
      if (profile.riot_game_name && profile.riot_tag_line) {
        const account = await getAccount(profile.riot_game_name, profile.riot_tag_line);
        if (!account) throw new HttpError(404, 'Não achamos mais esta conta Riot. Se você mudou o nome ou a tag, desvincule e vincule de novo.');
        puuid = account.puuid;
      }
      const data = await collectRiotData(puuid);
      const { error } = await admin.from('profiles').update({ ...data, riot_puuid: puuid }).eq('id', userId);
      if (error) throw error;
      return json({ synced: true });
    }

    if (action === 'unlink') {
      const { error } = await admin.from('profiles').update({
        riot_puuid: null, riot_verified: false, riot_game_name: null, riot_tag_line: null, riot_platform: null,
        profile_icon_id: null, summoner_level: null, rank_solo: null, rank_flex: null,
        top_mastery: [], recent_form: null, riot_synced_at: null,
      }).eq('id', userId);
      if (error) throw error;
      return json({ unlinked: true });
    }

    // Exclui a conta do DuoUp: prints no Storage + login. O resto (perfil, posts, mensagens,
    // fila, avaliações, amizades) é apagado em cascata pelo banco.
    if (action === 'delete_account') {
      const bucket = admin.storage.from('post-images');
      const { data: files } = await bucket.list(userId, { limit: 1000 });
      if (files?.length) await bucket.remove(files.map((f) => `${userId}/${f.name}`));
      const { error } = await admin.auth.admin.deleteUser(userId);
      if (error) throw error;
      return json({ deleted: true });
    }

    throw new HttpError(400, 'Ação desconhecida.');
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 500;
    console.error(err);
    // erros do Supabase (PostgrestError) não são instâncias de Error, mas têm .message
    const message = (err as { message?: string })?.message;
    return json({ error: message ? (status === 500 ? `Erro no servidor: ${message}` : message) : 'Erro inesperado.' }, status);
  }
});
