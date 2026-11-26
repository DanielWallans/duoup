// Camada de dados: tudo que fala com o Supabase passa por aqui.
// Converte as linhas do banco (snake_case) para o formato que os componentes já usam.
import { supabase } from './supabase';

export const DEFAULT_AVATAR =
  "data:image/svg+xml;utf8,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2064%2064'%3E%3Crect%20width%3D'64'%20height%3D'64'%20fill%3D'%2315233a'%2F%3E%3Ccircle%20cx%3D'32'%20cy%3D'25'%20r%3D'11'%20fill%3D'%236b5428'%2F%3E%3Cpath%20d%3D'M12%2060c2-12%2010-18%2020-18s18%206%2020%2018z'%20fill%3D'%236b5428'%2F%3E%3Cpath%20d%3D'M22%2022l10-8%2010%208-3%202.6-7-5.6-7%205.6z'%20fill%3D'%23d4af6a'%2F%3E%3C%2Fsvg%3E";

const PROFILE_COLUMNS =
  'id, nickname, bio, avatar_url, elo_solo, elo_flex, role_primary, role_secondary, top_champions, ' +
  'riot_verified, riot_game_name, riot_tag_line, profile_icon_id, summoner_level, rank_solo, rank_flex, top_mastery, recent_form, riot_synced_at, ' +
  'banner_skin, honor_level, clash_trophies, clash_best_tier';

// ---------- Data Dragon (dados públicos de campeões e skins) ----------
const DDRAGON = 'https://ddragon.leagueoflegends.com';
let ddVersion = null;
let championList = null;
const championDetails = {};

export async function getDDragonVersion() {
  if (!ddVersion) ddVersion = (await (await fetch(`${DDRAGON}/api/versions.json`)).json())[0];
  return ddVersion;
}

// [{ id: 'Vayne', name: 'Vayne' }, ...] em ordem alfabética
export async function getChampionList() {
  if (championList) return championList;
  const v = await getDDragonVersion();
  const data = await (await fetch(`${DDRAGON}/cdn/${v}/data/pt_BR/champion.json`)).json();
  championList = Object.values(data.data)
    .map((c) => ({ id: c.id, name: c.name, iconUrl: `${DDRAGON}/cdn/${v}/img/champion/${c.id}.png` }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  return championList;
}

// skins de um campeão: [{ num, name }]
export async function getChampionSkins(championId) {
  if (championDetails[championId]) return championDetails[championId];
  const v = await getDDragonVersion();
  const data = await (await fetch(`${DDRAGON}/cdn/${v}/data/pt_BR/champion/${championId}.json`)).json();
  const champ = data.data[championId];
  championDetails[championId] = champ.skins.map((s) => ({ num: s.num, name: s.num === 0 ? champ.name : s.name }));
  return championDetails[championId];
}

export const skinSplashUrl = (championId, num) => `${DDRAGON}/cdn/img/champion/splash/${championId}_${num}.jpg`;
export const skinLoadingUrl = (championId, num) => `${DDRAGON}/cdn/img/champion/loading/${championId}_${num}.jpg`;

const TIERS_PT = {
  IRON: 'Ferro', BRONZE: 'Bronze', SILVER: 'Prata', GOLD: 'Ouro', PLATINUM: 'Platina', EMERALD: 'Esmeralda',
  DIAMOND: 'Diamante', MASTER: 'Mestre', GRANDMASTER: 'Grão-Mestre', CHALLENGER: 'Desafiante',
};
const APEX = ['MASTER', 'GRANDMASTER', 'CHALLENGER'];

// { tier: 'GOLD', rank: 'II', lp: 45 } -> "Ouro II · 45 PDL"
export const formatRank = (r) => {
  if (!r?.tier) return '';
  const name = TIERS_PT[r.tier] || r.tier;
  return `${APEX.includes(r.tier) ? name : `${name} ${r.rank}`} · ${r.lp} PDL`;
};

export const profileIconUrl = (id) =>
  `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/profile-icons/${id}.jpg`;

// Com a conta Riot vinculada, elo, campeões e ícone vêm da Riot; sem ela, do que o jogador digitou.
export const mapProfile = (row) => {
  if (!row) return row;
  const linked = !!row.riot_verified;
  return {
    uid: row.id,
    nickname: row.nickname,
    bio: row.bio || '',
    avatarImageUrl: linked && row.profile_icon_id != null ? profileIconUrl(row.profile_icon_id) : row.avatar_url || '',
    eloSoloQ: linked ? formatRank(row.rank_solo) || 'Sem elo' : row.elo_solo || '',
    eloFlex: linked ? formatRank(row.rank_flex) || 'Sem elo' : row.elo_flex || '',
    roles: { primary: row.role_primary || null, secondary: row.role_secondary || null },
    topChampions: linked && row.top_mastery?.length ? row.top_mastery : row.top_champions || [],
    bannerSkin: row.banner_skin || null,
    honorLevel: row.honor_level ?? null,
    clashTrophies: row.clash_trophies ?? 0,
    clashBestTier: row.clash_best_tier ?? null,
    riot: linked
      ? {
          gameName: row.riot_game_name,
          tagLine: row.riot_tag_line,
          level: row.summoner_level,
          rankSolo: row.rank_solo,
          rankFlex: row.rank_flex,
          recentForm: row.recent_form,
          syncedAt: row.riot_synced_at,
        }
      : null,
  };
};

// ---------- Riot (via Edge Function "riot") ----------
export async function riotAction(action, payload = {}) {
  const { data, error } = await supabase.functions.invoke('riot', { body: { action, ...payload } });
  if (error) {
    // a função devolve { error: "mensagem" } no corpo das respostas de erro
    let message = 'Não foi possível falar com a Riot agora.';
    let body = null;
    try {
      body = await error.context?.json();
      if (body?.error) message = body.error;
    } catch { /* corpo não era JSON */ }
    const err = new Error(message);
    err.details = body;
    throw err;
  }
  return data;
}

export async function getRiotLinkRequest(uid) {
  return check(await supabase.from('riot_link_requests').select('game_name, tag_line, expected_icon, created_at').eq('user_id', uid).maybeSingle());
}

const check = ({ data, error }) => {
  if (error) throw error;
  return data;
};

// ---------- Perfis ----------
export async function getProfile(uid) {
  const row = check(await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', uid).maybeSingle());
  return mapProfile(row);
}

export async function updateMyProfile(uid, p) {
  const patch = {};
  if (p.nickname !== undefined) patch.nickname = p.nickname.trim();
  if (p.bio !== undefined) patch.bio = p.bio;
  if (p.avatarImageUrl !== undefined) patch.avatar_url = p.avatarImageUrl;
  if (p.eloSoloQ !== undefined) patch.elo_solo = p.eloSoloQ;
  if (p.eloFlex !== undefined) patch.elo_flex = p.eloFlex;
  if (p.roles !== undefined) {
    patch.role_primary = p.roles.primary || null;
    patch.role_secondary = p.roles.secondary || null;
  }
  if (p.topChampions !== undefined) patch.top_champions = p.topChampions;
  if (p.bannerSkin !== undefined) patch.banner_skin = p.bannerSkin;
  if (p.honorLevel !== undefined) patch.honor_level = p.honorLevel;
  if (p.clashTrophies !== undefined) patch.clash_trophies = p.clashTrophies;
  if (p.clashBestTier !== undefined) patch.clash_best_tier = p.clashBestTier;
  check(await supabase.from('profiles').update(patch).eq('id', uid));
}

export async function getFeedbackCounts(uid) {
  return check(await supabase.rpc('feedback_counts', { target: uid })) || {};
}

export async function sendFeedback(fromId, toId, type) {
  check(await supabase.from('profile_feedback').upsert({ from_id: fromId, to_id: toId, type, created_at: new Date().toISOString() }));
}

// ---------- Amizades ----------
export async function sendFriendRequest(myId, targetId) {
  const { error } = await supabase.from('friendships').insert({ requester_id: myId, addressee_id: targetId });
  if (error) {
    if (error.code === '23505') throw new Error('Já existe um pedido ou amizade com este jogador.');
    throw error;
  }
}

export async function acceptFriendRequest(myId, requesterId) {
  check(await supabase.from('friendships').update({ status: 'accepted' }).eq('requester_id', requesterId).eq('addressee_id', myId));
}

export async function removeFriendship(myId, otherId) {
  check(
    await supabase
      .from('friendships')
      .delete()
      .or(`and(requester_id.eq.${myId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${myId})`)
  );
}

// Retorna { friends: [...perfis], requests: [...perfis que me pediram] }
export async function getFriendships(myId) {
  const rows = check(
    await supabase
      .from('friendships')
      .select(`status, requester_id, addressee_id,
        requester:profiles!friendships_requester_id_fkey(${PROFILE_COLUMNS}),
        addressee:profiles!friendships_addressee_id_fkey(${PROFILE_COLUMNS})`)
  );
  const friends = [];
  const requests = [];
  for (const r of rows) {
    const other = mapProfile(r.requester_id === myId ? r.addressee : r.requester);
    if (r.status === 'accepted') friends.push(other);
    else if (r.addressee_id === myId) requests.push(other);
  }
  return { friends, requests };
}

// ---------- Chat geral ----------
const mapGeneralMessage = (m) => ({
  id: m.id,
  text: m.text,
  createdAt: m.created_at,
  user: {
    uid: m.author?.id,
    nickname: m.author?.nickname || 'Jogador',
    // perfil vinculado à Riot usa o ícone e o elo da conta
    eloSoloQ: (m.author && mapAuthor(m.author).eloSoloQ) || 'Unranked',
    avatarUrl: (m.author && mapAuthor(m.author).avatarImageUrl) || DEFAULT_AVATAR,
  },
  replyingTo: m.parent
    ? { originalMessageId: m.parent.id, originalSenderNickname: m.parent.author?.nickname, originalMessageText: m.parent.text }
    : null,
  reactions: (m.message_reactions || []).reduce((acc, r) => {
    (acc[r.emoji] = acc[r.emoji] || []).push({ uid: r.user_id, nickname: r.profiles?.nickname || '' });
    return acc;
  }, {}),
});

export async function getGeneralMessages(limit = 50) {
  const rows = check(
    await supabase
      .from('general_messages')
      .select(`id, text, created_at,
        author:profiles!general_messages_user_id_fkey(id, nickname, elo_solo, avatar_url, riot_verified, profile_icon_id, rank_solo),
        parent:reply_to(id, text, author:profiles!general_messages_user_id_fkey(nickname)),
        message_reactions(emoji, user_id, profiles(nickname))`)
      .order('created_at', { ascending: false })
      .limit(limit)
  );
  return rows.reverse().map(mapGeneralMessage);
}

export async function sendGeneralMessage(userId, text, replyTo = null) {
  check(await supabase.from('general_messages').insert({ user_id: userId, text: text.trim(), reply_to: replyTo }));
}

export async function toggleReaction(userId, messageId, emoji, alreadyReacted) {
  if (alreadyReacted) {
    check(await supabase.from('message_reactions').delete().match({ message_id: messageId, user_id: userId, emoji }));
  } else {
    check(await supabase.from('message_reactions').insert({ message_id: messageId, user_id: userId, emoji }));
  }
}

// ---------- Chat privado ----------
export async function getPrivateMessages(myId, friendId) {
  return check(
    await supabase
      .from('private_messages')
      .select('id, sender_id, recipient_id, text, created_at')
      .or(`and(sender_id.eq.${myId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${myId})`)
      .order('created_at', { ascending: true })
      .limit(200)
  );
}

export async function sendPrivateMessage(myId, friendId, text) {
  check(await supabase.from('private_messages').insert({ sender_id: myId, recipient_id: friendId, text: text.trim() }));
}

// ---------- Fila de duo (funções no banco: supabase/fila.sql) ----------
const rpc = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data;
};

export const queueJoin = ({ queueType, myRole, wantedRole, mood, mic }) =>
  rpc('queue_join', { p_queue: queueType, p_my_role: myRole, p_wanted_role: wantedRole, p_mood: mood, p_mic: mic });
export const queuePoll = () => rpc('queue_poll');
export const queueLeave = () => rpc('queue_leave');
export const matchRespond = (matchId, accept) => rpc('match_respond', { p_match: matchId, p_accept: accept });

// ---------- Painel de moderação (setup.sql, seção 9; só administradores) ----------
const mapModUser = (u) => ({
  uid: u.id,
  nickname: u.nickname,
  avatar: (u.riot_verified && u.profile_icon_id != null ? profileIconUrl(u.profile_icon_id) : u.avatar_url) || DEFAULT_AVATAR,
  banned: u.banned ?? !!u.banned_at,
  bannedAt: u.banned_at || null,
  banReason: u.reason || null,
  banUntil: u.until || null,
});

export async function isAdmin() {
  try { return !!(await rpc('is_admin')); } catch { return false; }
}

export async function getModReports() {
  return ((await rpc('mod_reports')) || []).map((r) => ({
    kind: r.kind,
    id: r.id,
    postId: r.post_id,
    body: r.body || '',
    images: r.images || [],
    hidden: !!r.hidden,
    createdAt: r.created_at,
    author: mapModUser(r.author),
    count: r.count,
    reasons: r.reasons || [],
    details: r.details || [],
    lastAt: r.last_at,
  }));
}
export const getBannedUsers = async () => ((await rpc('mod_banned_users')) || []).map(mapModUser);
export const modSetHidden = (kind, id, hidden) => rpc('mod_set_hidden', { p_kind: kind, p_id: id, p_hidden: hidden });
export const modDismissReports = (kind, id) => rpc('mod_dismiss_reports', { p_kind: kind, p_id: id });
// days: 1..365 ou null (permanente). reason: obrigatório ao banir.
export const modSetBanned = (userId, banned, reason = null, days = null) =>
  rpc('mod_set_banned', { p_user: userId, p_banned: banned, p_reason: reason, p_days: days });

// suspensão da minha conta: { bannedAt, reason, until } ou null
export async function getMyBanStatus() {
  const b = await rpc('my_ban_status');
  return b ? { bannedAt: b.banned_at, reason: b.reason, until: b.until } : null;
}

// nome de atendente do administrador (usado nas respostas dos tickets)
export const getMySupportName = () => rpc('my_support_name');
export const setMySupportName = (name) => rpc('set_support_name', { p_name: name });

// proposta + perfil público do outro jogador
export async function getMatchWithOpponent(matchId, myId) {
  const m = check(await supabase.from('duo_matches').select('*').eq('id', matchId).maybeSingle());
  if (!m) return null;
  const otherId = m.player_a === myId ? m.player_b : m.player_a;
  const [opponent, feedback] = await Promise.all([getProfile(otherId), getFeedbackCounts(otherId)]);
  const iAmA = m.player_a === myId;
  return {
    ...m,
    opponent,
    opponentFeedback: feedback,
    iAccepted: iAmA ? m.a_accepted : m.b_accepted,
    theyAccepted: iAmA ? m.b_accepted : m.a_accepted,
  };
}

// ---------- Feed (supabase/feed.sql) ----------
const POST_BUCKET = 'post-images';
export const FEED_PAGE = 12;

// reduz o print antes de enviar: no máximo 1920px de largura, em WebP
async function compressImage(file) {
  if (file.type === 'image/gif') return { blob: file, ext: 'gif' }; // gifs animados ficam como estão
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / bitmap.width);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.86));
  return { blob, ext: 'webp' };
}

export async function uploadPostImage(userId, file) {
  const { blob, ext } = await compressImage(file);
  if (blob.size > 5 * 1024 * 1024) throw new Error('Imagem muito grande, mesmo depois de comprimida. Use uma de até 5 MB.');
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(POST_BUCKET).upload(path, blob, { contentType: blob.type || `image/${ext}` });
  if (error) throw new Error(error.message);
  return supabase.storage.from(POST_BUCKET).getPublicUrl(path).data.publicUrl;
}

const POST_SELECT = `id, body, images, created_at, user_id,
  author:profiles!posts_user_id_fkey(id, nickname, avatar_url, elo_solo, riot_verified, profile_icon_id, rank_solo),
  post_likes(count), post_comments(count)`;

const mapAuthor = (a) => (a ? mapProfile({ ...a, top_champions: [], top_mastery: [] }) : null);

const mapPost = (p, likedSet) => ({
  id: p.id,
  body: p.body,
  images: p.images || [],
  createdAt: p.created_at,
  userId: p.user_id,
  author: mapAuthor(p.author),
  likes: p.post_likes?.[0]?.count ?? 0,
  comments: p.post_comments?.[0]?.count ?? 0,
  liked: likedSet.has(p.id),
});

// página do feed; `before` = created_at do último post já carregado
export async function getFeed(myId, before = null) {
  let q = supabase.from('posts').select(POST_SELECT).order('created_at', { ascending: false }).limit(FEED_PAGE);
  if (before) q = q.lt('created_at', before);
  const rows = check(await q);
  let liked = new Set();
  if (myId && rows.length) {
    const mine = check(await supabase.from('post_likes').select('post_id').eq('user_id', myId).in('post_id', rows.map((r) => r.id)));
    liked = new Set(mine.map((l) => l.post_id));
  }
  return rows.map((r) => mapPost(r, liked));
}

export async function getPost(postId, myId) {
  const row = check(await supabase.from('posts').select(POST_SELECT).eq('id', postId).maybeSingle());
  if (!row) return null;
  let liked = new Set();
  if (myId) {
    const mine = check(await supabase.from('post_likes').select('post_id').eq('user_id', myId).eq('post_id', postId));
    liked = new Set(mine.map((l) => l.post_id));
  }
  return mapPost(row, liked);
}

export async function createPost(userId, body, images) {
  return check(await supabase.from('posts').insert({ user_id: userId, body: body.trim(), images }).select('id').single());
}

export async function deletePost(postId) {
  check(await supabase.from('posts').delete().eq('id', postId));
}

export async function setLike(postId, userId, like) {
  if (like) {
    const { error } = await supabase.from('post_likes').insert({ post_id: postId, user_id: userId });
    if (error && error.code !== '23505') throw error;
  } else {
    check(await supabase.from('post_likes').delete().match({ post_id: postId, user_id: userId }));
  }
}

export async function getComments(postId) {
  const rows = check(await supabase
    .from('post_comments')
    .select('id, body, created_at, user_id, author:profiles!post_comments_user_id_fkey(id, nickname, avatar_url, riot_verified, profile_icon_id)')
    .eq('post_id', postId)
    .order('created_at', { ascending: true })
    .limit(100));
  return rows.map((c) => ({ id: c.id, body: c.body, createdAt: c.created_at, userId: c.user_id, author: mapAuthor(c.author) }));
}

export async function addComment(postId, userId, body) {
  check(await supabase.from('post_comments').insert({ post_id: postId, user_id: userId, body: body.trim() }));
}

export async function deleteComment(commentId) {
  check(await supabase.from('post_comments').delete().eq('id', commentId));
}

export const timeAgo = (iso) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 604800) return `${Math.floor(s / 86400)} d`;
  return new Date(iso).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};

// ---------- Avaliação depois do duo (setup.sql, seção 7) ----------
export async function getPendingDuoReviews() {
  const rows = await rpc('pending_duo_reviews');
  const partners = await Promise.all((rows || []).map((r) => getProfile(r.partner_id).catch(() => null)));
  return (rows || []).map((r, i) => ({ matchId: r.match_id, queueType: r.queue_type, matchedAt: r.matched_at, partner: partners[i] }))
    .filter((r) => r.partner);
}

export const reviewDuo = (matchId, played, type = null) =>
  rpc('review_duo', { p_match: matchId, p_played: played, p_type: type });

// ---------- Moderação (setup.sql, seção 8) ----------
export const REPORT_REASONS = [
  { id: 'spam', label: 'Spam ou propaganda' },
  { id: 'ofensa', label: 'Ofensa, assédio ou ameaça' },
  { id: 'odio', label: 'Racismo, ódio ou preconceito' },
  { id: 'sexual', label: 'Pornografia ou conteúdo sexual' },
  { id: 'golpe', label: 'Golpe ou venda de conta' },
  { id: 'outro', label: 'Outro motivo' },
];

export async function reportContent(kind, id, reason, details) {
  await rpc('report_content', { p_kind: kind, p_id: id, p_reason: reason, p_details: details || null });
}

export async function getBlockedIds(myId) {
  if (!myId) return new Set();
  const rows = check(await supabase.from('user_blocks').select('blocked_id').eq('blocker_id', myId));
  return new Set(rows.map((r) => r.blocked_id));
}

export async function blockUser(myId, targetId) {
  const { error } = await supabase.from('user_blocks').insert({ blocker_id: myId, blocked_id: targetId });
  if (error && error.code !== '23505') throw error;
}

export async function unblockUser(myId, targetId) {
  check(await supabase.from('user_blocks').delete().match({ blocker_id: myId, blocked_id: targetId }));
}

// Lista de bloqueados compartilhada entre feed, chats e perfil: bloquear num lugar vale em todos
let blockedCache = { uid: null, ids: new Set(), loaded: false };
const blockListeners = new Set();
const emitBlocks = () => blockListeners.forEach((fn) => fn(blockedCache.ids));

export function subscribeBlocks(fn) {
  blockListeners.add(fn);
  return () => blockListeners.delete(fn);
}

export async function loadBlocks(myId) {
  if (!myId) return new Set();
  if (blockedCache.uid === myId && blockedCache.loaded) return blockedCache.ids;
  const ids = await getBlockedIds(myId);
  blockedCache = { uid: myId, ids, loaded: true };
  emitBlocks();
  return ids;
}

export async function setBlocked(myId, targetId, block) {
  if (block) await blockUser(myId, targetId); else await unblockUser(myId, targetId);
  const ids = new Set(blockedCache.uid === myId ? blockedCache.ids : []);
  if (block) ids.add(targetId); else ids.delete(targetId);
  blockedCache = { uid: myId, ids, loaded: true };
  emitBlocks();
}

// lista de bloqueados com o perfil de cada um (para desbloquear)
const MINI_PROFILE = 'id, nickname, avatar_url, riot_verified, profile_icon_id, elo_solo, rank_solo';
const miniProfile = (p) => (p ? mapProfile({ ...p, top_champions: [], top_mastery: [] }) : null);

export async function getBlockedProfiles(myId) {
  const rows = check(await supabase
    .from('user_blocks')
    .select(`blocked_id, created_at, profile:profiles!user_blocks_blocked_id_fkey(${MINI_PROFILE})`)
    .eq('blocker_id', myId)
    .order('created_at', { ascending: false }));
  return rows.map((r) => ({ uid: r.blocked_id, blockedAt: r.created_at, profile: miniProfile(r.profile) }));
}

export async function unblockAll(myId) {
  check(await supabase.from('user_blocks').delete().eq('blocker_id', myId));
  blockedCache = { uid: myId, ids: new Set(), loaded: true };
  emitBlocks();
}

// ---------- Notificações, histórico e estatísticas (setup.sql, seção 10) ----------
export async function getNotifications(limit = 30) {
  const rows = check(await supabase
    .from('notifications')
    .select(`id, kind, post_id, match_id, ticket_id, read_at, created_at, actor:profiles!notifications_actor_id_fkey(${MINI_PROFILE})`)
    .order('created_at', { ascending: false })
    .limit(limit));
  return rows.map((n) => ({
    id: n.id,
    kind: n.kind,
    postId: n.post_id,
    matchId: n.match_id,
    ticketId: n.ticket_id,
    read: !!n.read_at,
    createdAt: n.created_at,
    actor: miniProfile(n.actor),
  }));
}
export const markNotificationsRead = () => rpc('mark_notifications_read');
export async function clearNotifications(myId) {
  check(await supabase.from('notifications').delete().eq('user_id', myId));
}

export async function getDuoHistory(limit = 20) {
  const rows = (await rpc('my_duo_history', { p_limit: limit })) || [];
  const ids = [...new Set(rows.map((r) => r.partner_id))];
  const profiles = ids.length
    ? check(await supabase.from('profiles').select(MINI_PROFILE + ', riot_game_name, riot_tag_line').in('id', ids))
    : [];
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return rows.map((r) => {
    const p = byId.get(r.partner_id);
    return {
      matchId: r.match_id,
      queueType: r.queue_type,
      matchedAt: r.matched_at,
      played: r.played,
      reviewType: r.review_type,
      partner: miniProfile(p),
      riotId: p?.riot_game_name ? `${p.riot_game_name}#${p.riot_tag_line}` : null,
    };
  });
}

export const getQueueStats = () => rpc('queue_stats');

// ---------- Busca de jogadores (nickname ou Riot ID "Nome#TAG") ----------
export async function searchPlayers(term, limit = 8) {
  // tira caracteres que quebram o filtro do PostgREST e os curingas do ilike
  const clean = (s) => s.replace(/[,()%_*\\]/g, ' ').trim();
  const [rawName, rawTag] = term.split('#');
  const name = clean(rawName || '');
  const tag = clean(rawTag || '');
  if (name.length < 2 && !tag) return [];

  let q = supabase
    .from('profiles')
    .select(`${MINI_PROFILE}, riot_game_name, riot_tag_line`)
    .is('banned_at', null)
    .limit(limit);
  if (term.includes('#')) {
    q = q.ilike('riot_game_name', `%${name}%`);
    if (tag) q = q.ilike('riot_tag_line', `${tag}%`);
  } else {
    q = q.or(`nickname.ilike.%${name}%,riot_game_name.ilike.%${name}%`);
  }
  const rows = check(await q);
  const lower = name.toLowerCase();
  // quem começa com o texto digitado vem primeiro
  const score = (r) => ((r.nickname || '').toLowerCase().startsWith(lower) || (r.riot_game_name || '').toLowerCase().startsWith(lower) ? 0 : 1);
  return rows
    .sort((a, b) => score(a) - score(b) || a.nickname.localeCompare(b.nickname, 'pt-BR'))
    .map((r) => ({
      ...miniProfile(r),
      riotId: r.riot_verified && r.riot_game_name ? `${r.riot_game_name}#${r.riot_tag_line}` : null,
    }));
}

// situação da amizade com outro jogador:
// 'none' | 'sent' (eu pedi, esperando) | 'received' (me pediu) | 'friends'
export async function getFriendshipStatus(myId, otherId) {
  const rows = check(await supabase
    .from('friendships')
    .select('requester_id, addressee_id, status')
    .or(`and(requester_id.eq.${myId},addressee_id.eq.${otherId}),and(requester_id.eq.${otherId},addressee_id.eq.${myId})`)
    .limit(1));
  const r = rows[0];
  if (!r) return 'none';
  if (r.status === 'accepted') return 'friends';
  return r.requester_id === myId ? 'sent' : 'received';
}

// ---------- Mensagens privadas não lidas (setup.sql, seção 11) ----------
// { [amigoId]: quantidade }
export async function getUnreadDmCounts() {
  const rows = (await rpc('unread_dm_counts')) || [];
  return Object.fromEntries(rows.map((r) => [r.sender_id, r.unread]));
}
export const markDmRead = (friendId) => rpc('mark_dm_read', { p_friend: friendId });

// ---------- Suporte: tickets (setup.sql, seção 12) ----------
export const TICKET_CATEGORIES = [
  { id: 'jogador', label: 'Denunciar jogador', hint: 'Ofensa, racismo, assédio, trapaça ou outra conduta de alguém.' },
  { id: 'bug', label: 'Problema no site', hint: 'Algo não funcionou, travou ou ficou estranho.' },
  { id: 'conta', label: 'Conta ou banimento', hint: 'Acesso, conta Riot, revisão de banimento.' },
  { id: 'outro', label: 'Outro assunto', hint: 'Dúvidas, sugestões e o que não se encaixa acima.' },
];
export const PLAYER_REPORT_REASONS = [
  { id: 'ofensa', label: 'Ofensa ou xingamento' },
  { id: 'racismo', label: 'Racismo, ódio ou preconceito' },
  { id: 'assedio', label: 'Assédio ou perseguição' },
  { id: 'ameaca', label: 'Ameaça' },
  { id: 'trapaca', label: 'Trapaça ou elo falso' },
  { id: 'afk', label: 'AFK ou sabotagem no duo' },
  { id: 'golpe', label: 'Golpe ou venda de conta' },
  { id: 'outro', label: 'Outro motivo' },
];
export const TICKET_STATUS = {
  aberto: 'Aberto',
  em_analise: 'Em análise',
  resolvido: 'Resolvido',
  fechado: 'Fechado',
};
export const ticketCategoryLabel = (id) => TICKET_CATEGORIES.find((c) => c.id === id)?.label || id;
export const playerReasonLabel = (id) => PLAYER_REPORT_REASONS.find((r) => r.id === id)?.label || id;

const TICKET_BUCKET = 'ticket-images';
const TICKET_SELECT = `id, user_id, category, subject, status, reason, page_url, sentry_event_id,
  unread_by_user, unread_by_staff, created_at, updated_at,
  author:profiles!tickets_user_id_fkey(${MINI_PROFILE}, banned_at),
  target:profiles!tickets_target_user_id_fkey(${MINI_PROFILE}, riot_game_name, riot_tag_line, banned_at)`;

const mapTicket = (t) => ({
  id: t.id,
  userId: t.user_id,
  category: t.category,
  subject: t.subject,
  status: t.status,
  reason: t.reason,
  pageUrl: t.page_url,
  sentryEventId: t.sentry_event_id,
  unreadByUser: t.unread_by_user,
  unreadByStaff: t.unread_by_staff,
  createdAt: t.created_at,
  updatedAt: t.updated_at,
  author: t.author ? { ...miniProfile(t.author), banned: !!t.author.banned_at } : null,
  target: t.target ? {
    ...miniProfile(t.target),
    riotId: t.target.riot_game_name ? `${t.target.riot_game_name}#${t.target.riot_tag_line}` : null,
    banned: !!t.target.banned_at,
  } : null,
});

// print do ticket: comprime como os do Feed e guarda na pasta privada do usuário
export async function uploadTicketImage(userId, file) {
  const { blob, ext } = await compressImage(file);
  if (blob.size > 5 * 1024 * 1024) throw new Error('Imagem muito grande, mesmo depois de comprimida. Use uma de até 5 MB.');
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await supabase.storage.from(TICKET_BUCKET).upload(path, blob, { contentType: blob.type || `image/${ext}` });
  if (error) throw new Error(error.message);
  return path;
}

// links temporários (1 hora) para ver os prints privados
async function signTicketImages(paths) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {};
  const { data, error } = await supabase.storage.from(TICKET_BUCKET).createSignedUrls(unique, 3600);
  if (error) return {};
  return Object.fromEntries((data || []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

export async function createTicket({ category, subject, body, targetId, reason, imagePath, pageUrl, sentryEventId }) {
  return rpc('create_ticket', {
    p_category: category,
    p_subject: subject,
    p_body: body,
    p_target: targetId || null,
    p_reason: reason || null,
    p_image: imagePath || null,
    p_page_url: pageUrl || null,
    p_sentry_event: sentryEventId || null,
  });
}

export async function getMyTickets(myId) {
  const rows = check(await supabase.from('tickets').select(TICKET_SELECT).eq('user_id', myId).order('updated_at', { ascending: false }));
  return rows.map(mapTicket);
}

// painel do suporte: status = 'abertos' (aberto + em análise) | 'resolvido' | 'fechado' | 'todos'
export async function getStaffTickets(status = 'abertos', category = null) {
  let q = supabase.from('tickets').select(TICKET_SELECT).order('updated_at', { ascending: false }).limit(100);
  if (status === 'abertos') q = q.in('status', ['aberto', 'em_analise']);
  else if (status !== 'todos') q = q.eq('status', status);
  if (category) q = q.eq('category', category);
  return check(await q).map(mapTicket);
}

export async function getTicket(ticketId) {
  const t = check(await supabase.from('tickets').select(TICKET_SELECT).eq('id', ticketId).maybeSingle());
  if (!t) return null;
  const msgs = check(await supabase
    .from('ticket_messages')
    .select(`id, author_id, is_staff, staff_name, body, image_path, created_at, author:profiles!ticket_messages_author_id_fkey(${MINI_PROFILE})`)
    .eq('ticket_id', ticketId)
    .order('created_at', { ascending: true }));
  const urls = await signTicketImages(msgs.map((m) => m.image_path));
  return {
    ...mapTicket(t),
    messages: msgs.map((m) => ({
      id: m.id,
      authorId: m.author_id,
      isStaff: m.is_staff,
      staffName: m.staff_name || null,
      body: m.body,
      imageUrl: m.image_path ? urls[m.image_path] || null : null,
      createdAt: m.created_at,
      author: miniProfile(m.author),
    })),
  };
}

export const replyTicket = (ticketId, body, imagePath) => rpc('reply_ticket', { p_ticket: ticketId, p_body: body, p_image: imagePath || null });
export const setTicketStatus = (ticketId, status) => rpc('set_ticket_status', { p_ticket: ticketId, p_status: status });
export const closeMyTicket = (ticketId) => rpc('close_my_ticket', { p_ticket: ticketId });
export const markTicketRead = (ticketId) => rpc('mark_ticket_read', { p_ticket: ticketId });

// Mensagem para o toast: se a conta está suspensa, mostra o aviso do banco; senão, o texto padrão
export const friendlyError = (err, fallback) =>
  (err?.message && /suspensa/i.test(err.message) ? err.message : fallback);
