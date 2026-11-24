import React from 'react';
import { Link } from 'react-router-dom';
import Header from '../components/Header';
import '../styles/LegalPage.css';

const UPDATED = '23 de novembro de 2026';

// E-mail público para dúvidas sobre dados. Deixe vazio para não exibir.
export const CONTACT_EMAIL = '';

const Contact = () =>
  CONTACT_EMAIL ? (
    <>pelo e-mail <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></>
  ) : (
    <>pelos canais de contato do DuoUp</>
  );

// ---------------------------------------------------------------- privacidade
const Privacy = () => (
  <>
    <h1>Política de Privacidade</h1>
    <p className="lg-updated">Última atualização: {UPDATED}</p>

    <p>
      Esta política explica quais dados o DuoUp coleta, para que usa e como você pode consultá-los ou apagá-los.
      Ela segue a Lei Geral de Proteção de Dados (Lei nº 13.709/2018, LGPD).
    </p>

    <h2>Dados que coletamos</h2>
    <h3>Que você informa</h3>
    <ul>
      <li><strong>Conta:</strong> e-mail e senha (a senha é guardada de forma criptografada pelo provedor de login, e nós não temos acesso a ela).</li>
      <li><strong>Perfil:</strong> nickname, biografia, rotas, fundo do perfil e, se você quiser, nível de honra e troféus do Clash.</li>
      <li><strong>Conteúdo:</strong> posts, prints, comentários, curtidas, mensagens do chat geral e do chat privado.</li>
      <li><strong>Fila de duo:</strong> modo, rotas, clima da partida e uso de microfone escolhidos ao entrar na fila.</li>
      <li><strong>Avaliações:</strong> as avaliações que você dá a outros jogadores depois de um duo.</li>
      <li>
        <strong>Suporte e denúncias:</strong> os tickets que você abre (texto e prints). Eles são vistos só por você e pela
        equipe do DuoUp; quem foi denunciado não fica sabendo quem denunciou.
      </li>
    </ul>

    <h3>Que vêm da Riot Games, quando você vincula sua conta</h3>
    <p>Só lemos dados da Riot depois que você vincula a conta e prova que ela é sua trocando o ícone de invocador. Usamos a API oficial da Riot para obter:</p>
    <ul>
      <li>Riot ID (nome e tag) e o identificador da conta (PUUID);</li>
      <li>ícone e nível de invocador;</li>
      <li>elo e PDL nas filas Solo/Duo e Flex;</li>
      <li>campeões com maior maestria;</li>
      <li>resultado (vitória ou derrota) das suas últimas 8 partidas ranqueadas.</li>
    </ul>
    <p>Esses dados só são atualizados quando você vincula a conta ou clica em "Atualizar dados". Não acompanhamos suas partidas em segundo plano.</p>

    <h3>Gerados pelo uso</h3>
    <ul>
      <li>Duos propostos, aceitos ou recusados na fila.</li>
      <li>Presença online: enquanto você está com o Feed aberto, outros jogadores veem que você está online. Isso não é guardado depois que você sai.</li>
      <li>Datas de criação de conta, posts e mensagens.</li>
      <li>
        Registros de erro: quando algo quebra no site, enviamos ao <strong>Sentry</strong> a mensagem do erro, a página,
        o navegador, o sistema, o identificador interno da sua conta e o seu nickname. Não enviamos seu e-mail nem o seu endereço IP.
      </li>
      <li>Relatos de problema: o texto e o print que você mandar em "Reportar problema", junto com os registros de erro daquele momento.</li>
    </ul>

    <h2>Para que usamos</h2>
    <ul>
      <li>Formar duos compatíveis por elo, rotas, clima e fase recente.</li>
      <li>Mostrar seu perfil, sua reputação e seu conteúdo para outros jogadores.</li>
      <li>Impedir que alguém finja ter um elo que não tem, usando os dados verificados da Riot.</li>
      <li>Manter o serviço seguro e funcionando.</li>
    </ul>
    <p>Não vendemos seus dados, não mostramos anúncios e não usamos ferramentas de rastreamento ou publicidade.</p>

    <h2>O que fica visível para outras pessoas</h2>
    <p>
      Seu perfil (nickname, ícone, elo, rotas, campeões, sequência de partidas, reputação, biografia e Riot ID),
      seus posts, comentários e mensagens do chat geral são públicos dentro do DuoUp. Mensagens do chat privado
      são vistas só por você e pela outra pessoa. Seu e-mail nunca é mostrado a outros jogadores.
      As avaliações aparecem apenas como totais na reputação: ninguém vê quem avaliou o quê.
    </p>

    <h2>Onde os dados ficam</h2>
    <p>
      Os dados são guardados no <strong>Supabase</strong> (banco de dados, login e armazenamento de imagens) e o site é
      hospedado pela <strong>Vercel</strong>. Os registros de erro e os relatos de problema ficam no <strong>Sentry</strong>. Esses provedores podem processar dados fora do Brasil, com as proteções
      previstas na LGPD. A chave de acesso à API da Riot fica apenas no servidor e nunca é enviada ao navegador.
    </p>

    <h2>Cookies e armazenamento local</h2>
    <p>
      Usamos apenas o armazenamento do navegador necessário para manter você conectado (a sessão de login).
      Não usamos cookies de publicidade ou de análise.
    </p>

    <h2>Por quanto tempo guardamos</h2>
    <ul>
      <li>Dados da conta, perfil e conteúdo: enquanto sua conta existir.</li>
      <li>Dados da Riot: enquanto a conta estiver vinculada. Ao desvincular, eles são apagados do seu perfil.</li>
      <li>Pedidos de verificação de conta Riot não concluídos: expiram em 30 minutos.</li>
      <li>Registros de erro e relatos de problema: até 90 dias no Sentry.</li>
      <li>Tickets de suporte e denúncias: enquanto sua conta existir (são apagados junto com ela).</li>
      <li>Ao excluir a conta, tudo é apagado: perfil, posts, prints, mensagens, avaliações, amizades e histórico da fila.</li>
    </ul>

    <h2>Seus direitos</h2>
    <p>Pela LGPD, você pode a qualquer momento:</p>
    <ul>
      <li><strong>Ver e corrigir</strong> seus dados, no seu perfil e em "Editar perfil";</li>
      <li><strong>Desvincular a conta Riot</strong>, no painel "Conta Riot" do seu perfil;</li>
      <li><strong>Apagar posts e comentários</strong> que você publicou;</li>
      <li><strong>Excluir sua conta</strong> e todos os dados dela, em "Editar perfil" → "Excluir minha conta";</li>
      <li>pedir informações sobre o tratamento dos seus dados <Contact />.</li>
    </ul>

    <h2>Idade mínima</h2>
    <p>
      O DuoUp é para maiores de 13 anos. Se você tem entre 13 e 18 anos, use o DuoUp com o conhecimento dos seus
      responsáveis.
    </p>

    <h2>Mudanças nesta política</h2>
    <p>Se mudarmos esta política, a data no topo da página será atualizada. Mudanças importantes serão avisadas no site.</p>

    <p className="lg-note">
      Veja também os <Link to="/termos">Termos de Uso</Link>.
    </p>
  </>
);

// ---------------------------------------------------------------- termos
const Terms = () => (
  <>
    <h1>Termos de Uso</h1>
    <p className="lg-updated">Última atualização: {UPDATED}</p>

    <p>
      Ao criar uma conta ou usar o DuoUp, você concorda com estes termos. Se não concordar, não use o serviço.
    </p>

    <h2>O que é o DuoUp</h2>
    <p>
      O DuoUp é um serviço gratuito para jogadores de League of Legends encontrarem duos, conversarem e
      compartilharem conteúdo. Ele usa a API oficial da Riot Games para mostrar dados das contas vinculadas.
    </p>
    <p>
      <strong>O DuoUp não é endossado pela Riot Games</strong> e não reflete as opiniões ou visões da Riot Games ou de
      qualquer pessoa oficialmente envolvida na produção ou gerenciamento de League of Legends. League of Legends e
      Riot Games são marcas registradas da Riot Games, Inc.
    </p>

    <h2>Sua conta</h2>
    <ul>
      <li>Você precisa ter pelo menos 13 anos.</li>
      <li>Você é responsável pela sua senha e por tudo o que acontece na sua conta.</li>
      <li>Só vincule uma conta Riot que seja sua. Tentar vincular a conta de outra pessoa leva à exclusão da sua conta no DuoUp.</li>
      <li>Uma conta Riot só pode estar vinculada a um perfil do DuoUp.</li>
    </ul>

    <h2>Regras de conduta</h2>
    <p>No DuoUp não é permitido:</p>
    <ul>
      <li>ofender, assediar, ameaçar ou discriminar outras pessoas, incluindo por raça, gênero, orientação sexual, religião, origem ou deficiência;</li>
      <li>publicar conteúdo sexual, violento, ilegal ou que exponha dados pessoais de terceiros;</li>
      <li>vender, comprar ou compartilhar contas, oferecer elojob ou boosting, ou divulgar programas de trapaça (scripts, hacks);</li>
      <li>enviar spam, propaganda não autorizada ou links maliciosos;</li>
      <li>se passar por outra pessoa, por um jogador profissional ou por funcionários da Riot Games;</li>
      <li>manipular avaliações, criar contas falsas ou tentar burlar a fila de duo;</li>
      <li>tentar acessar dados de outros usuários ou atacar o funcionamento do site.</li>
    </ul>

    <h2>Fila de duo e avaliações</h2>
    <p>
      A fila sugere duos com base nos dados disponíveis, mas não garantimos o comportamento de nenhum jogador nem o
      resultado das partidas. Avalie os duos com honestidade: as avaliações formam a reputação que outros jogadores
      usam para decidir com quem jogar.
    </p>

    <h2>Conteúdo que você publica</h2>
    <p>
      Os posts, prints, comentários e mensagens continuam sendo seus. Ao publicar, você autoriza o DuoUp a armazenar e
      exibir esse conteúdo dentro do serviço. Você declara ter o direito de publicar o que envia.
    </p>

    <h2>Moderação</h2>
    <p>
      Podemos remover conteúdo e suspender ou excluir contas que violem estes termos, com ou sem aviso prévio,
      especialmente em casos graves.
    </p>

    <h2>Disponibilidade</h2>
    <p>
      O DuoUp é oferecido "como está". Podemos mudar, pausar ou encerrar recursos a qualquer momento. Dados vindos da
      Riot dependem da disponibilidade da API da Riot Games e podem ficar temporariamente desatualizados.
    </p>

    <h2>Encerrar sua conta</h2>
    <p>
      Você pode excluir sua conta a qualquer momento em "Editar perfil" → "Excluir minha conta". Os dados são apagados
      como descrito na <Link to="/privacidade">Política de Privacidade</Link>.
    </p>

    <h2>Mudanças nos termos</h2>
    <p>
      Se mudarmos estes termos, a data no topo será atualizada. Continuar usando o DuoUp depois disso significa que você
      aceita a nova versão.
    </p>

    <h2>Lei aplicável</h2>
    <p>Estes termos seguem as leis da República Federativa do Brasil.</p>

    <p className="lg-note">Dúvidas sobre estes termos podem ser enviadas <Contact />.</p>
  </>
);

const LegalPage = ({ user, doc }) => (
  <div className="legal-page">
    <Header user={user} />
    <main className="lg">
      <nav className="lg-tabs" aria-label="Documentos">
        <Link to="/privacidade" className={doc === 'privacidade' ? 'on' : ''}>Privacidade</Link>
        <Link to="/termos" className={doc === 'termos' ? 'on' : ''}>Termos de Uso</Link>
      </nav>
      <article className="lg-doc">{doc === 'termos' ? <Terms /> : <Privacy />}</article>
    </main>
  </div>
);

export default LegalPage;
