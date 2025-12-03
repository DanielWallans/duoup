const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');

// Carrega a sua chave de serviço
const serviceAccount = require('./serviceAccountKey.json');

// Inicia a ligação com o Firebase
admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();
const app = express();
const PORT = 4000;

app.use(cors());
app.use(express.json()); // Middleware para o servidor entender JSON

// --- ROTAS DE AMIZADE (JÁ EXISTENTES) ---

// Rota para ADICIONAR amigos
app.post('/api/friends/add', async (req, res) => {
  try {
    const { currentUserUid, targetUserId } = req.body;
    if (!currentUserUid || !targetUserId || currentUserUid === targetUserId) {
      return res.status(400).json({ error: 'Dados inválidos.' });
    }
    const currentUserFriendsRef = db.collection('users').doc(currentUserUid).collection('friends').doc(targetUserId);
    const targetUserFriendsRef = db.collection('users').doc(targetUserId).collection('friends').doc(currentUserUid);
    const batch = db.batch();
    batch.set(currentUserFriendsRef, { status: 'pending_sent', since: admin.firestore.FieldValue.serverTimestamp() });
    batch.set(targetUserFriendsRef, { status: 'pending_received', since: admin.firestore.FieldValue.serverTimestamp() });
    await batch.commit();
    res.status(200).json({ success: true, message: 'Pedido de amizade enviado!' });
  } catch (error) {
    console.error("Erro no backend ao adicionar amigo:", error);
    res.status(500).json({ success: false, error: 'Erro interno do servidor.' });
  }
});

// Rota para ACEITAR um pedido de amizade
app.post('/api/friends/accept', async (req, res) => {
  try {
    const { currentUserUid, requesterId } = req.body;
    if (!currentUserUid || !requesterId) {
      return res.status(400).json({ error: 'Faltam informações para aceitar o pedido.' });
    }
    const currentUserFriendRef = db.collection('users').doc(currentUserUid).collection('friends').doc(requesterId);
    const requesterFriendRef = db.collection('users').doc(requesterId).collection('friends').doc(currentUserUid);
    await currentUserFriendRef.update({ status: 'friends' });
    await requesterFriendRef.update({ status: 'friends' });
    res.status(200).json({ success: true, message: 'Pedido de amizade aceite!' });
  } catch (error) {
    console.error("Erro no backend ao aceitar amizade:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro interno no servidor.' });
  }
});

// Rota para RECUSAR/REMOVER um pedido de amizade
app.post('/api/friends/decline', async (req, res) => {
  try {
    const { currentUserUid, requesterId } = req.body;
    if (!currentUserUid || !requesterId) {
      return res.status(400).json({ error: 'Faltam informações para recusar o pedido.' });
    }
    const currentUserFriendRef = db.collection('users').doc(currentUserUid).collection('friends').doc(requesterId);
    const requesterFriendRef = db.collection('users').doc(requesterId).collection('friends').doc(currentUserUid);
    await currentUserFriendRef.delete();
    await requesterFriendRef.delete();
    res.status(200).json({ success: true, message: 'Pedido de amizade recusado.' });
  } catch (error) {
    console.error("Erro no backend ao recusar amizade:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro interno no servidor.' });
  }
});

// ==================================================================
// NOVA ROTA: Criar uma Equipa do Clash
// ==================================================================
app.post('/api/clash/teams/create', async (req, res) => {
  try {
    const { teamData, captainData } = req.body;
    if (!teamData || !captainData || !captainData.uid) {
      return res.status(400).json({ error: 'Faltam dados para criar a equipa.' });
    }
    const newTeam = {
      ...teamData, // name, tier, captainRole, vagas
      captainId: captainData.uid,
      captainNickname: captainData.nickname,
      captainAvatarUrl: captainData.avatarImageUrl || '',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };
    await db.collection('clashTeams').add(newTeam);
    res.status(200).json({ success: true, message: 'A sua equipa foi listada com sucesso!' });
  } catch (error) {
    console.error("Erro no backend ao criar equipa do Clash:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor.' });
  }
});

// ==================================================================
// NOVA ROTA: Criar/Atualizar Perfil de Utilizador
// ==================================================================
app.post('/api/users/profile', async (req, res) => {
  const { uid, profileData } = req.body;

  if (!uid || !profileData) {
    return res.status(400).json({ error: 'UID do utilizador e dados do perfil são obrigatórios.' });
  }

  try {
    await db.collection('users').doc(uid).set(profileData, { merge: true });
    res.status(200).json({ success: true, message: 'Perfil criado/atualizado com sucesso!' });
  } catch (error) {
    console.error("Erro no backend ao criar/atualizar perfil:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor ao processar o perfil.' });
  }
});

// ==================================================================
// NOVA ROTA: Obter Perfil de Utilizador
// ==================================================================
app.get('/api/users/profile/:uid', async (req, res) => {
  const { uid } = req.params;

  if (!uid) {
    return res.status(400).json({ error: 'UID do utilizador é obrigatório.' });
  }

  try {
    const userDoc = await db.collection('users').doc(uid).get();
    if (!userDoc.exists) {
      return res.status(404).json({ error: 'Utilizador não encontrado.' });
    }
    res.status(200).json({ success: true, profile: userDoc.data() });
  } catch (error) {
    console.error("Erro no backend ao obter perfil:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor ao obter o perfil.' });
  }
});

// ==================================================================
// NOVA ROTA: Dar Feedback a um Utilizador
// ==================================================================
app.post('/api/users/feedback', async (req, res) => {
  const { targetUid, feedbackType } = req.body;

  if (!targetUid || !feedbackType) {
    return res.status(400).json({ error: 'UID do alvo e tipo de feedback são obrigatórios.' });
  }

  try {
    const userRef = db.collection('users').doc(targetUid);
    // Usamos a notação de ponto para incrementar um campo dentro de um mapa
    await userRef.update({
      [`feedback.${feedbackType}`]: admin.firestore.FieldValue.increment(1)
    });
    res.status(200).json({ success: true, message: 'Feedback enviado com sucesso!' });
  } catch (error) {
    console.error("Erro no backend ao enviar feedback:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor ao enviar o feedback.' });
  }
});

// ==================================================================
// NOVA ROTA: Listar Amigos e Pedidos Pendentes
// ==================================================================
app.get('/api/friends/:uid', async (req, res) => {
  try {
    const { uid } = req.params;
    if (!uid) {
      return res.status(400).json({ error: 'UID do utilizador é obrigatório.' });
    }

    const friendsCollectionRef = db.collection('users').doc(uid).collection('friends');
    const snapshot = await friendsCollectionRef.get();

    if (snapshot.empty) {
      return res.status(200).json({ success: true, friends: [] });
    }

    // Itera sobre os documentos de amigos para obter os detalhes de cada um
    const friendsPromises = snapshot.docs.map(async (friendDoc) => {
      const friendId = friendDoc.id;
      const friendStatus = friendDoc.data().status;

      const userProfileDoc = await db.collection('users').doc(friendId).get();
      if (userProfileDoc.exists) {
        return {
          id: friendId,
          status: friendStatus,
          ...userProfileDoc.data() // nickname, avatarImageUrl, etc.
        };
      }
      return null; // Caso o perfil do amigo não seja encontrado
    });

    const friendsList = (await Promise.all(friendsPromises)).filter(friend => friend !== null);

    res.status(200).json({ success: true, friends: friendsList });

  } catch (error) {
    console.error("Erro no backend ao listar amigos:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro interno no servidor.' });
  }
});

// ==================================================================
// NOVA ROTA: Listar TODAS as Equipas do Clash
// ==================================================================
app.get('/api/clash/teams', async (req, res) => {
  try {
    const teamsSnapshot = await db.collection('clashTeams').orderBy('createdAt', 'desc').get();
    const teams = teamsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.status(200).json({ success: true, teams });
  } catch (error) {
    console.error("Erro no backend ao listar equipas:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor.' });
  }
});

// ==================================================================
// NOVA ROTA: Apagar uma Equipa do Clash
// ==================================================================
app.delete('/api/clash/teams/:teamId', async (req, res) => {
  try {
    const { teamId } = req.params;
    const { userId } = req.body; // O ID do usuário que está a tentar apagar

    if (!teamId || !userId) {
      return res.status(400).json({ error: 'Faltam dados para apagar a equipa.' });
    }

    const teamRef = db.collection('clashTeams').doc(teamId);
    const teamDoc = await teamRef.get();

    if (!teamDoc.exists) {
      return res.status(404).json({ error: 'Equipa não encontrada.' });
    }

    // Verifica se o usuário é o capitão da equipa
    if (teamDoc.data().captainId !== userId) {
      return res.status(403).json({ error: 'Apenas o capitão pode apagar a equipa.' });
    }

    await teamRef.delete();
    res.status(200).json({ success: true, message: 'A sua listagem foi removida.' });
  } catch (error) {
    console.error("Erro no backend ao apagar equipa:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor.' });
  }
});

// ==================================================================
// NOVA ROTA: Listar-se como Jogador (Clash)
// ==================================================================
app.post('/api/clash/players/create', async (req, res) => {
  try {
    const { playerData } = req.body;
    if (!playerData || !playerData.uid) {
      return res.status(400).json({ error: 'Faltam dados do jogador.' });
    }

    // Verifica se o jogador já está listado
    const existingPlayerQuery = await db.collection('clashPlayers').where('uid', '==', playerData.uid).get();
    if (!existingPlayerQuery.empty) {
      return res.status(400).json({ error: 'Você já está listado como jogador.' });
    }

    const newPlayer = {
      ...playerData,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    };

    await db.collection('clashPlayers').add(newPlayer);
    res.status(200).json({ success: true, message: 'Você foi listado como jogador com sucesso!' });
  } catch (error) {
    console.error("Erro no backend ao listar jogador:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor.' });
  }
});

// ==================================================================
// NOVA ROTA: Listar TODOS os Jogadores Disponíveis (Clash)
// ==================================================================
app.get('/api/clash/players', async (req, res) => {
  try {
    const playersSnapshot = await db.collection('clashPlayers').orderBy('createdAt', 'desc').get();
    const players = playersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    res.status(200).json({ success: true, players });
  } catch (error) {
    console.error("Erro no backend ao listar jogadores:", error);
    res.status(500).json({ success: false, error: 'Ocorreu um erro no servidor.' });
  }
});

// ==================================================================
// ROTAS DE CONVITES PARA EQUIPA (CLASH)
// ==================================================================

// Enviar convite
app.post('/api/clash/invitations/send', async (req, res) => {
  try {
    const { teamId, teamName, teamTier, inviterId, inviteeId } = req.body;
    if (!teamId || !inviteeId) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }

    // Verifica se já existe convite pendente
    const existingInvites = await db.collection('clashInvitations')
      .where('teamId', '==', teamId)
      .where('inviteeId', '==', inviteeId)
      .where('status', '==', 'pending')
      .get();

    if (!existingInvites.empty) {
      return res.status(400).json({ error: 'Já existe um convite pendente para este jogador.' });
    }

    await db.collection('clashInvitations').add({
      teamId,
      teamName,
      teamTier,
      inviterId,
      inviteeId,
      status: 'pending',
      createdAt: admin.firestore.FieldValue.serverTimestamp()
    });

    res.status(200).json({ success: true, message: 'Convite enviado com sucesso!' });
  } catch (error) {
    console.error("Erro ao enviar convite:", error);
    res.status(500).json({ success: false, error: 'Erro interno.' });
  }
});

// Buscar convites de um usuário
app.get('/api/clash/invitations/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const snapshot = await db.collection('clashInvitations')
      .where('inviteeId', '==', userId)
      .where('status', 'in', ['pending', 'hold']) // Mostra pendentes e em espera
      // .orderBy('createdAt', 'desc') // Removido para evitar erro de índice no Firestore
      .get();

    let invitations = [];
    for (const doc of snapshot.docs) {
      const inviteData = doc.data();
      // Buscar detalhes atualizados da equipa (membros, etc)
      const teamDoc = await db.collection('clashTeams').doc(inviteData.teamId).get();
      let teamDetails = {};
      if (teamDoc.exists) {
        teamDetails = teamDoc.data();
      }
      
      invitations.push({
        id: doc.id,
        ...inviteData,
        teamDetails // Inclui detalhes da equipa (vagas preenchidas, etc)
      });
    }

    // Ordenar em memória
    invitations.sort((a, b) => {
      const dateA = a.createdAt ? a.createdAt.toDate() : new Date(0);
      const dateB = b.createdAt ? b.createdAt.toDate() : new Date(0);
      return dateB - dateA;
    });

    res.status(200).json({ success: true, invitations });
  } catch (error) {
    console.error("Erro ao buscar convites:", error);
    res.status(500).json({ success: false, error: 'Erro interno.' });
  }
});

// Responder a convite (Aceitar, Recusar, Em Espera)
app.post('/api/clash/invitations/respond', async (req, res) => {
  try {
    const { invitationId, action, userId, userNickname, userAvatar, role } = req.body; 
    // action: 'accept', 'decline', 'hold'
    // role: 'TOP', 'JUNGLE', etc. (obrigatório se action === 'accept')

    const inviteRef = db.collection('clashInvitations').doc(invitationId);
    const inviteDoc = await inviteRef.get();

    if (!inviteDoc.exists) {
      return res.status(404).json({ error: 'Convite não encontrado.' });
    }

    const inviteData = inviteDoc.data();
    if (inviteData.inviteeId !== userId) {
      return res.status(403).json({ error: 'Não autorizado.' });
    }

    if (action === 'accept') {
      // Adicionar usuário à equipa
      const teamRef = db.collection('clashTeams').doc(inviteData.teamId);
      const teamDoc = await teamRef.get();
      
      if (!teamDoc.exists) {
        return res.status(404).json({ error: 'Equipa não existe mais.' });
      }

      const teamData = teamDoc.data();
      
      // Verifica se a role foi fornecida e se é válida
      if (!role || !teamData.vagas.hasOwnProperty(role)) {
        return res.status(400).json({ error: 'Rota inválida ou não especificada.' });
      }

      // Verifica se a vaga está livre
      if (teamData.vagas[role] !== null) {
        return res.status(400).json({ error: `A vaga de ${role} já está ocupada.` });
      }

      // Atualiza a vaga com o usuário
      await teamRef.update({
        [`vagas.${role}`]: {
          uid: userId,
          nickname: userNickname,
          avatarImageUrl: userAvatar || ''
        }
      });

      await inviteRef.update({ status: 'accepted' });

      // Remover o usuário da lista de jogadores disponíveis (clashPlayers)
      const playersQuery = await db.collection('clashPlayers').where('uid', '==', userId).get();
      if (!playersQuery.empty) {
        const batch = db.batch();
        playersQuery.forEach(doc => {
          batch.delete(doc.ref);
        });
        await batch.commit();
      }
      
      res.status(200).json({ success: true, message: `Você entrou na equipa como ${role}!` });

    } else if (action === 'decline') {
      await inviteRef.update({ status: 'declined' });
      res.status(200).json({ success: true, message: 'Convite recusado.' });
    } else if (action === 'hold') {
      await inviteRef.update({ status: 'hold' });
      res.status(200).json({ success: true, message: 'Convite colocado em espera.' });
    } else {
      res.status(400).json({ error: 'Ação inválida.' });
    }

  } catch (error) {
    console.error("Erro ao responder convite:", error);
    res.status(500).json({ success: false, error: 'Erro interno.' });
  }
});


app.listen(PORT, () => {
  console.log(`Servidor backend do DuoUp a rodar na porta http://localhost:${PORT}`);
});