<p align="center">
  <img src="public/favicon.svg" width="88" alt="Logo do DuoUp" />
</p>

<h1 align="center">DuoUp</h1>

<p align="center"><strong>A rede social para achar duo no League of Legends.</strong><br/>
Entre na fila e o DuoUp encontra alguém do seu elo, na rota que falta e no mesmo momento que você.</p>

---

## O problema

Hoje, quem quer um duo no LoL entra em grupos de Discord e fica mandando mensagem esperando alguém chamar. Quem está em elo baixo quase nunca é chamado, e quando alguém aceita, ninguém sabe se o elo informado é verdade, se a pessoa joga a rota que falta ou se está num dia bom ou ruim.

## A ideia

O DuoUp troca o "fica mandando mensagem" por uma **fila**, como a do próprio jogo. Você diz como quer jogar e o sistema escolhe sozinho um duo compatível, usando **dados reais da conta Riot**, e não o que cada um digita.

Um exemplo: perdi 5 partidas seguidas e quero jogar com calma para sair do tilt. A fila prioriza outro jogador que também vem de derrotas, está no meu elo e joga a rota que eu preciso. Ou o contrário: estou numa sequência de vitórias e quero um duo tryhard para continuar subindo.

---

## Como funciona

### 1. Conta Riot verificada
Cada jogador vincula a conta Riot ao perfil. Para provar que a conta é dele, o DuoUp pede que troque o **ícone de invocador** no cliente do LoL para um ícone sorteado e confere pela API da Riot. Depois do vínculo, o perfil é preenchido automaticamente com:

- **Elo** Solo/Duo e Flex, com PDL
- **Ícone** e **nível** de invocador
- Os **campeões principais**, pela maestria (na mesma ordem do cliente)
- As **últimas ranqueadas** e a **sequência atual** ("3 vitórias seguidas", "2 derrotas seguidas")

Esses dados não podem ser editados pelo site: só a integração com a Riot escreve neles.

### 2. Fila de duo
O jogador escolhe:

| Opção | Valores |
|---|---|
| Modo | Solo/Duo, Flex, Normal ou ARAM |
| Eu jogo de | Topo, Selva, Meio, Atirador, Suporte ou Qualquer |
| Quero um duo de | as mesmas rotas (some no ARAM) |
| Clima da partida | Tryhard, De boa ou Sair do tilt (sugerido pela sequência real) |
| Microfone | Uso call ou Sem call |

O matchmaking roda **dentro do banco de dados** e segue estas regras:

- **Elo compatível:** até 1 tier de diferença nas ranqueadas (a mesma regra de duo da Riot), 2 na Normal e 3 no ARAM.
- **Rotas que se completam:** o que eu jogo é o que o outro procura, e vice-versa.
- **Mesmo clima de partida.** Depois de 1 minuto na fila essa exigência cai, para ninguém ficar preso.
- **Prioridade** para quem está na mesma fase (os dois vindo de vitórias ou os dois de derrotas), depois para o elo mais próximo e por fim para quem espera há mais tempo.
- Quem recusou um duo não é juntado de novo com a mesma pessoa por 10 minutos.

Quando o duo é encontrado, os dois veem o card um do outro (elo, rotas, reputação e últimas partidas) e têm **20 segundos para aceitar**, como no "partida encontrada" do jogo. Se os dois aceitam, viram amigos no DuoUp e recebem o Riot ID do outro para adicionar no LoL.

### 3. Avaliação depois do duo
15 minutos depois de um duo formado, cada jogador recebe um card: **"Como foi jogar com Fulano?"**. As opções são *Bom companheiro*, *Estratégico*, *Jogou muito*, *Tóxico* ou *AFK ou quitou*, além de *Não chegamos a jogar*. As respostas formam a **reputação** do perfil, que aparece para os próximos duos na fila. Cada pessoa tem uma avaliação por jogador, para ninguém inflar ou afundar a reputação de alguém sozinho.

### 4. Taverna
O espaço social do DuoUp, com duas abas:

- **Feed:** posts com texto e até 4 prints (colar com Ctrl+V, arrastar ou escolher o arquivo), curtidas, comentários e visualização em tela cheia. Os prints são comprimidos antes do envio. Posts novos aparecem em tempo real.
- **Chat geral:** conversa aberta com respostas e reações, e a lista de quem está online agora.

Amigos também têm **chat privado**.

### 5. Perfil
Banner com a splash art de qualquer skin escolhida pelo jogador, avatar hexagonal, elo, rotas, sequência de partidas, cartas dos campeões principais, biografia e o anel de reputação. Honra e troféus do Clash podem ser informados pelo próprio jogador e aparecem marcados como **"declarado"**, porque a API pública da Riot não fornece esses dados.

---

## Arquitetura

```mermaid
flowchart LR
  U[Navegador<br/>React] -- login, dados, tempo real --> S[(Supabase<br/>Postgres + Auth<br/>Realtime + Storage)]
  U -- vincular / atualizar conta --> F[Edge Function<br/>riot]
  F -- chave da Riot guardada no servidor --> R[API da Riot]
  F -- grava dados verificados --> S
  S -- matchmaking<br/>queue_join / queue_poll --> S
```

| Parte | Tecnologia | Papel |
|---|---|---|
| Interface | React, React Router, Framer Motion, GSAP, Three.js | Páginas, animações e a cena 3D do Nexus |
| Banco e login | Supabase (Postgres, Auth) | Contas, perfis, fila, feed e chats |
| Segurança dos dados | Row Level Security do Postgres | Cada usuário só altera o que é dele, direto no banco |
| Tempo real | Supabase Realtime e Presence | Feed, chat, amizades e quem está online |
| Imagens | Supabase Storage | Prints do feed, numa pasta por usuário |
| Integração Riot | Supabase Edge Function (`riot`) | Única parte que fala com a API da Riot; a chave nunca chega ao navegador |
| Matchmaking | Funções SQL (`queue_join`, `queue_poll`, `match_respond`) | Formação de duos sem servidor próprio |
| Dados públicos do jogo | Data Dragon e CommunityDragon | Nomes, ícones, skins e splash arts |

### APIs da Riot usadas

| Endpoint | Para quê |
|---|---|
| `account-v1` | Encontrar a conta pelo Riot ID (`Nome#TAG`) |
| `summoner-v4` | Ícone, nível e a verificação pelo ícone |
| `league-v4` | Elo Solo/Duo e Flex |
| `champion-mastery-v4` | Campeões principais |
| `match-v5` | Últimas ranqueadas e sequência de vitórias/derrotas |

### Estrutura do projeto

```
src/
  pages/        Landing (login), Taverna, Fila de duo, Perfil
  components/   Nexus 3D, feed, painel Riot, seletor de fundo, avaliação, chats
  styles/       Um CSS por componente, com o tema em index.css
  api.js        Toda a comunicação com o Supabase
supabase/
  setup.sql                Banco completo (tabelas, regras, matchmaking, feed)
  functions/riot/index.ts  Integração com a Riot
  simulacao.sql            Jogadores-robô para testar a fila (só desenvolvimento)
  limpeza-testes.sql       Apaga dados de teste antes de publicar
```

---

## Identidade visual

O tema é **"o Rift à noite"**: azul-abismo, ouro de forja e magia arcana, com cantos chanfrados no lugar de cantos arredondados e avatares em hexágono, como as peças hextech do jogo. A tela de login tem o **Nexus da fila** em 3D: anéis rúnicos girando em volta de um cristal enquanto dois orbes, os dois jogadores, se procuram e se encontram no centro. As páginas trocam com uma transição de portões que se fecham e se abrem.

A logo é um brasão hexagonal com **duas divisas subindo juntas**, uma dourada e uma arcana: os dois jogadores do duo formando uma seta de "subir de elo".

---

<p align="center"><sub>DuoUp não é endossado pela Riot Games e não reflete as opiniões ou visões da Riot Games ou de qualquer pessoa oficialmente envolvida na produção ou gerenciamento de League of Legends. League of Legends e Riot Games são marcas registradas da Riot Games, Inc.</sub></p>
