import React, { useState, useEffect } from 'react';
import Modal from 'react-modal';
import IconSelectorModal from './IconSelectorModal'; // O seletor de ícones que criamos
import { toast } from 'react-toastify';
import { DEFAULT_AVATAR, riotAction, getDDragonVersion } from '../api';
import { supabase } from '../supabase';
import { promptDialog } from './Dialog';
import '../styles/EditProfileModal.css';

Modal.setAppElement('#root');

const allRoles = ["Top", "Jungle", "Mid", "ADC", "Support"];

const EditProfileModal = ({ isOpen, onRequestClose, userData, onSave, riotLinked = false }) => {
  const [deleting, setDeleting] = useState(false);

  // Exclusão definitiva: pede para digitar EXCLUIR antes de chamar o servidor
  const deleteAccount = async () => {
    const typed = await promptDialog({
      title: 'Excluir conta',
      message: 'Isso apaga sua conta e todos os seus dados, sem volta.\nPara confirmar, digite EXCLUIR.',
      requireText: 'EXCLUIR',
      confirmLabel: 'Excluir para sempre',
      danger: true,
    });
    if (typed?.trim().toUpperCase() !== 'EXCLUIR') return;
    setDeleting(true);
    try {
      await riotAction('delete_account');
      await supabase.auth.signOut();
      window.location.assign('/login');
    } catch (err) {
      toast.error(err.message || 'Não foi possível excluir a conta.');
      setDeleting(false);
    }
  };
  // Estados para cada campo do formulário
  const [nickname, setNickname] = useState('');
  const [bio, setBio] = useState('');
  const [honorLevel, setHonorLevel] = useState('');
  const [clashTrophies, setClashTrophies] = useState(0);
  const [clashBestTier, setClashBestTier] = useState('');
  const [eloSoloQ, setEloSoloQ] = useState('');
  const [eloFlex, setEloFlex] = useState('');
  const [roles, setRoles] = useState({ primary: null, secondary: null });
  const [avatarImageUrl, setAvatarImageUrl] = useState('');
  const [isIconModalOpen, setIsIconModalOpen] = useState(false);
  const [champions, setChampions] = useState([
    { name: '', masteryLevel: '', masteryPoints: '' },
    { name: '', masteryLevel: '', masteryPoints: '' },
    { name: '', masteryLevel: '', masteryPoints: '' },
  ]);

  // Preenche o formulário com os dados atuais quando o modal é aberto
  useEffect(() => {
    if (userData) {
      setNickname(userData.nickname || '');
      setBio(userData.bio || '');
      setHonorLevel(userData.honorLevel ?? '');
      setClashTrophies(userData.clashTrophies ?? 0);
      setClashBestTier(userData.clashBestTier ?? '');
      setEloSoloQ(userData.eloSoloQ || '');
      setEloFlex(userData.eloFlex || '');
      setRoles(userData.roles || { primary: null, secondary: null });
      setAvatarImageUrl(userData.avatarImageUrl || DEFAULT_AVATAR);
      
      const existingChamps = userData.topChampions || [];
      const champsData = [0, 1, 2].map(i => ({
          name: existingChamps[i]?.name || '',
          masteryLevel: existingChamps[i]?.masteryLevel || '',
          masteryPoints: existingChamps[i]?.masteryPoints || '',
      }));
      setChampions(champsData);
    }
  }, [isOpen, userData]);

  const handleRoleClick = (role) => {
    const { primary, secondary } = roles;
    if (primary === role) { setRoles({ primary: secondary, secondary: null }); } 
    else if (secondary === role) { setRoles({ ...roles, secondary: null }); } 
    else if (!primary) { setRoles({ ...roles, primary: role }); } 
    else if (!secondary) { setRoles({ ...roles, secondary: role }); } 
    else { setRoles({ ...roles, secondary: role }); }
  };

  const handleChampionChange = (index, field, value) => {
    const newChampions = [...champions];
    newChampions[index][field] = value;
    setChampions(newChampions);
  };

  const handleIconSelect = (selectedIconUrl) => {
    setAvatarImageUrl(selectedIconUrl);
    setIsIconModalOpen(false);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    let ddv = '15.1.1';
    try { ddv = await getDDragonVersion(); } catch { /* usa a versão de reserva */ }

    const updatedChampions = champions
      .filter(champ => champ.name.trim() !== '')
      .map(champ => {
        const cleanName = champ.name.trim().charAt(0).toUpperCase() + champ.name.trim().slice(1).replace(/\s/g, '').replace(/'/g, '');
        return {
          name: champ.name.trim(),
          masteryLevel: Number(champ.masteryLevel) || 0,
          masteryPoints: Number(champ.masteryPoints) || 0,
          iconUrl: `https://ddragon.leagueoflegends.com/cdn/${ddv}/img/champion/${cleanName}.png`,
          splashUrl: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${cleanName}_0.jpg`
        };
      });
      
    // Com a conta Riot vinculada, elo, ícone e campeões vêm da Riot e não são editáveis aqui
    const updatedData = riotLinked
      ? { nickname, bio, roles }
      : { nickname, bio, eloSoloQ, eloFlex, roles, avatarImageUrl, topChampions: updatedChampions };
    updatedData.honorLevel = honorLevel === '' ? null : Number(honorLevel);
    updatedData.clashTrophies = Math.max(0, Math.min(999, Number(clashTrophies) || 0));
    updatedData.clashBestTier = clashBestTier === '' ? null : Number(clashBestTier);
    onSave(updatedData);
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onRequestClose={onRequestClose}
        className="edit-profile-modal"
        overlayClassName="edit-profile-overlay"
      >
        <div className="modal-header">
          <h2>Editar Perfil</h2>
          <button onClick={onRequestClose} className="close-button">&times;</button>
        </div>
        <form onSubmit={handleSave} className="modal-form">
          
          {riotLinked && (
            <p className="riot-note">Elo, ícone e campeões vêm da sua conta Riot. Use "Atualizar dados" no perfil para puxar as mudanças.</p>
          )}
          {!riotLinked && <div className="form-group avatar-edit-group">
            <label>Ícone do Perfil</label>
            <div className="avatar-preview-container">
              <img src={avatarImageUrl} alt="Avatar atual" className="avatar-preview" />
              <button type="button" onClick={() => setIsIconModalOpen(true)} className="button-secondary">Alterar Ícone</button>
            </div>
          </div>}

          <div className="form-group">
            <label htmlFor="nickname">Nickname</label>
            <input id="nickname" type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          </div>

          <div className="form-group">
            <label htmlFor="bio">Biografia</label>
            <textarea id="bio" value={bio} onChange={(e) => setBio(e.target.value)} rows="3"></textarea>
          </div>

          {!riotLinked && <div className="form-row">
            <div className="form-group">
              <label htmlFor="eloSoloQ">Elo Solo/Duo</label>
              <input id="eloSoloQ" type="text" value={eloSoloQ} onChange={(e) => setEloSoloQ(e.target.value)} placeholder="Ex: Ouro IV"/>
            </div>
            <div className="form-group">
              <label htmlFor="eloFlex">Elo Flex</label>
              <input id="eloFlex" type="text" value={eloFlex} onChange={(e) => setEloFlex(e.target.value)} placeholder="Ex: Prata I"/>
            </div>
          </div>}

          <div className="form-group">
            <label>Rotas</label>
            <div className="roles-button-container">
                {allRoles.map(role => {
                    const isPrimary = roles.primary === role;
                    const isSecondary = roles.secondary === role;
                    const roleClass = isPrimary ? 'primary' : isSecondary ? 'secondary' : '';
                    return (<button type="button" key={role} className={`role-select-button ${roleClass}`} onClick={() => handleRoleClick(role)}>{role}</button>);
                })}
            </div>
          </div>

          <fieldset className="declared-group">
            <legend>Informado por você</legend>
            <p className="declared-hint">A API da Riot não mostra honra nem troféus do Clash. Esses dados aparecem no perfil marcados como "declarado".</p>
            <div className="form-row declared-row">
              <div className="form-group">
                <label htmlFor="honorLevel">Nível de honra</label>
                <select id="honorLevel" value={honorLevel} onChange={(e) => setHonorLevel(e.target.value)}>
                  <option value="">Não mostrar</option>
                  {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>Nível {n}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="clashTrophies">Troféus do Clash</label>
                <input id="clashTrophies" type="number" min="0" max="999" value={clashTrophies} onChange={(e) => setClashTrophies(e.target.value)} />
              </div>
              <div className="form-group">
                <label htmlFor="clashBestTier">Melhor tier no Clash</label>
                <select id="clashBestTier" value={clashBestTier} onChange={(e) => setClashBestTier(e.target.value)}>
                  <option value="">Nenhum</option>
                  <option value="1">Tier I</option>
                  <option value="2">Tier II</option>
                  <option value="3">Tier III</option>
                  <option value="4">Tier IV</option>
                </select>
              </div>
            </div>
          </fieldset>

          {!riotLinked && <div className="form-group">
            <label>Top 3 Campeões</label>
            <div className="champions-form-group">
              {champions.map((champ, index) => (
                <div key={index} className="champion-input-row">
                  <input type="text" value={champ.name} onChange={(e) => handleChampionChange(index, 'name', e.target.value)} placeholder={`Campeão ${index + 1}`} className="champ-input-name" />
                  <select value={champ.masteryLevel} onChange={(e) => handleChampionChange(index, 'masteryLevel', e.target.value)} className="champ-input-level">
                    <option value="">Nível</option>
                    {[7, 6, 5, 4, 3, 2, 1].map(lvl => <option key={lvl} value={lvl}>M{lvl}</option>)}
                  </select>
                  <input type="number" value={champ.masteryPoints} onChange={(e) => handleChampionChange(index, 'masteryPoints', e.target.value)} placeholder="Pontos" className="champ-input-points" />
                </div>
              ))}
            </div>
          </div>}

          <div className="modal-actions">
            <button type="button" onClick={onRequestClose} className="button-secondary">Cancelar</button>
            <button type="submit" className="button-primary">Salvar Alterações</button>
          </div>

          <div className="danger-zone">
            <p>
              <strong>Excluir minha conta</strong>
              Apaga para sempre seu perfil, posts, prints, mensagens, avaliações, amizades e o vínculo com a Riot.
            </p>
            <button type="button" className="danger-button" onClick={deleteAccount} disabled={deleting}>
              {deleting ? 'Excluindo' : 'Excluir minha conta'}
            </button>
          </div>
        </form>
      </Modal>

      {/* O Modal do seletor de ícones é renderizado aqui */}
      <IconSelectorModal
        isOpen={isIconModalOpen}
        onRequestClose={() => setIsIconModalOpen(false)}
        onIconSelect={handleIconSelect}
      />
    </>
  );
};

export default EditProfileModal;