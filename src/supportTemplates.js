// Respostas prontas do suporte (aba Tickets da Moderação).
// Marcadores trocados na hora: {jogador} quem abriu o ticket, {agente} seu nome de atendente,
// {alvo} o jogador denunciado, {ticket} o número do ticket.
// status: para qual status o ticket vai depois de enviar (null = não muda).
// categories: em quais tipos de ticket o modelo aparece (vazio = todos).
// Para criar ou mudar um modelo, edite esta lista.

export const SUPPORT_TEMPLATES = [
  {
    id: 'recebido',
    label: 'Recebi, vou analisar',
    status: 'em_analise',
    categories: [],
    text: `Olá, {jogador}!

Meu nome é {agente} e eu represento o grupo de suporte do DuoUp. Recebi o seu ticket #{ticket} e já estou analisando o caso com atenção.

Assim que eu tiver novidades, te aviso por aqui. Você recebe uma notificação no sino quando eu responder.`,
  },
  {
    id: 'mais-info',
    label: 'Pedir mais detalhes',
    status: 'em_analise',
    categories: [],
    text: `Olá, {jogador}!

Aqui é {agente}, do grupo de suporte do DuoUp. Para eu conseguir seguir com a análise, preciso de mais alguns detalhes:

- quando aconteceu (dia e horário aproximado);
- onde aconteceu (chat geral, chat privado, comentário, partida);
- se possível, prints da conversa ou da tela.

É só responder aqui mesmo, neste ticket.`,
  },
  {
    id: 'denuncia-procedente',
    label: 'Denúncia confirmada: jogador punido',
    status: 'resolvido',
    categories: ['jogador'],
    text: `Olá, {jogador}!

Meu nome é {agente} e eu represento o grupo de suporte do DuoUp. Analisamos a sua denúncia contra {alvo} e confirmamos que houve violação das regras de conduta do DuoUp.

Medidas já foram aplicadas à conta. Por respeito à privacidade de todos, não podemos compartilhar detalhes da punição.

Obrigado por ajudar a manter o DuoUp um lugar respeitoso. Racismo, ódio e ofensas não têm espaço aqui.`,
  },
  {
    id: 'denuncia-sem-provas',
    label: 'Denúncia sem provas suficientes',
    status: 'resolvido',
    categories: ['jogador'],
    text: `Olá, {jogador}!

Aqui é {agente}, do grupo de suporte do DuoUp. Analisamos a sua denúncia contra {alvo}, mas não encontramos provas suficientes para aplicar uma punição neste momento.

Isso não quer dizer que não aconteceu. Se você tiver prints ou mais detalhes, responda neste ticket que eu reabro a análise. Se preferir não interagir mais com essa pessoa, use o botão Bloquear no perfil dela.`,
  },
  {
    id: 'bug-recebido',
    label: 'Problema registrado',
    status: 'em_analise',
    categories: ['bug'],
    text: `Olá, {jogador}!

Meu nome é {agente} e eu represento o grupo de suporte do DuoUp. Obrigado por avisar! Já registramos o problema e a equipe está trabalhando na correção.

Te aviso por aqui assim que estiver resolvido.`,
  },
  {
    id: 'bug-corrigido',
    label: 'Problema corrigido',
    status: 'resolvido',
    categories: ['bug'],
    text: `Olá, {jogador}!

Aqui é {agente}, do grupo de suporte do DuoUp. O problema que você relatou foi corrigido.

Recarregue a página com Ctrl+Shift+R (no celular, feche e abra o navegador). Se ainda acontecer, responda aqui que eu reabro o ticket.

Obrigado pela ajuda!`,
  },
  {
    id: 'ban-revogado',
    label: 'Revisão aceita: banimento revogado',
    status: 'resolvido',
    categories: ['conta'],
    text: `Olá, {jogador}!

Meu nome é {agente} e eu represento o grupo de suporte do DuoUp. Revisamos a suspensão da sua conta e decidimos revogá-la. Sua conta já está liberada.

Contamos com você para seguir as regras de conduta. Bom jogo!`,
  },
  {
    id: 'ban-mantido',
    label: 'Revisão negada: banimento mantido',
    status: 'resolvido',
    categories: ['conta'],
    text: `Olá, {jogador}!

Aqui é {agente}, do grupo de suporte do DuoUp. Revisamos a suspensão da sua conta com cuidado e ela foi mantida, porque a violação das regras de conduta foi confirmada.

Se a suspensão for temporária, a conta é liberada automaticamente no fim do prazo.`,
  },
  {
    id: 'encerrar',
    label: 'Encerrar por falta de resposta',
    status: 'fechado',
    categories: [],
    text: `Olá, {jogador}!

Aqui é {agente}, do grupo de suporte do DuoUp. Como não tivemos retorno, estou encerrando este ticket.

Se ainda precisar de ajuda, é só abrir um novo em Suporte e denúncias.`,
  },
];

export const templatesFor = (category) => SUPPORT_TEMPLATES.filter((t) => !t.categories.length || t.categories.includes(category));

export const fillTemplate = (template, { jogador, agente, alvo, ticket }) =>
  template.text
    .replaceAll('{jogador}', jogador || 'invocador')
    .replaceAll('{agente}', agente || 'Suporte')
    .replaceAll('{alvo}', alvo || 'o jogador denunciado')
    .replaceAll('{ticket}', String(ticket ?? ''));
