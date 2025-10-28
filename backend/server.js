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


app.listen(PORT, () => {
  console.log(`Servidor backend do DuoUp a rodar na porta http://localhost:${PORT}`);
});