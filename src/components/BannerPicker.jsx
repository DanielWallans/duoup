import React, { useEffect, useMemo, useState } from 'react';
import Modal from 'react-modal';
import { motion, AnimatePresence } from 'framer-motion';
import { FaArrowLeft, FaTimes } from 'react-icons/fa';
import { getChampionList, getChampionSkins, skinLoadingUrl, skinSplashUrl } from '../api';
import '../styles/BannerPicker.css';

Modal.setAppElement('#root');

const EASE = [0.7, 0, 0.2, 1];
const normalize = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// Escolha do fundo do perfil: campeão -> skin. Usa os dados públicos do Data Dragon.
const BannerPicker = ({ isOpen, onClose, current, onSave }) => {
  const [champions, setChampions] = useState([]);
  const [query, setQuery] = useState('');
  const [champion, setChampion] = useState(null); // { id, name }
  const [skins, setSkins] = useState([]);
  const [preview, setPreview] = useState(null); // { championId, num, name }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPreview(current || null);
    setChampion(null);
    setQuery('');
    getChampionList().then(setChampions).catch(() => setChampions([]));
  }, [isOpen, current]);

  useEffect(() => {
    if (!champion) return;
    setSkins([]);
    getChampionSkins(champion.id).then(setSkins).catch(() => setSkins([]));
  }, [champion]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    return q ? champions.filter((c) => normalize(c.name).includes(q)) : champions;
  }, [champions, query]);

  const save = async (value) => {
    setSaving(true);
    try {
      await onSave(value);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onRequestClose={onClose} className="bp-modal" overlayClassName="bp-overlay" contentLabel="Escolher fundo do perfil">
      {/* prévia grande da skin escolhida */}
      <div className="bp-preview">
        <AnimatePresence>
          {preview && (
            <motion.div
              key={`${preview.championId}_${preview.num}`}
              className="bp-preview-art"
              style={{ backgroundImage: `url(${skinSplashUrl(preview.championId, preview.num)})` }}
              initial={{ opacity: 0, scale: 1.06 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.6, ease: EASE }}
            />
          )}
        </AnimatePresence>
        <div className="bp-preview-shade" />
        <div className="bp-preview-bar">
          <span className="bp-preview-name">{preview ? preview.name : 'Sem fundo escolhido: o banner usa seu campeão em destaque'}</span>
          <div className="bp-preview-actions">
            {current && <button className="bp-link" onClick={() => save(null)} disabled={saving}>Remover fundo</button>}
            <button className="hx-button" onClick={() => save(preview)} disabled={!preview || saving}>{saving ? 'Salvando' : 'Usar este fundo'}</button>
          </div>
        </div>
        <button className="bp-close" onClick={onClose} aria-label="Fechar"><FaTimes /></button>
      </div>

      <div className="bp-body">
        {!champion ? (
          <>
            <input className="bp-search" placeholder="Buscar campeão" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus />
            <div className="bp-champs">
              {filtered.map((c) => (
                <button key={c.id} className="bp-champ" onClick={() => setChampion(c)}>
                  <img src={c.iconUrl} alt="" loading="lazy" />
                  <span>{c.name}</span>
                </button>
              ))}
              {filtered.length === 0 && <p className="bp-empty">Nenhum campeão com esse nome.</p>}
            </div>
          </>
        ) : (
          <>
            <button className="bp-back" onClick={() => setChampion(null)}><FaArrowLeft /> {champion.name}</button>
            <div className="bp-skins">
              {skins.map((s) => {
                const active = preview?.championId === champion.id && preview?.num === s.num;
                return (
                  <button
                    key={s.num}
                    className={`bp-skin ${active ? 'active' : ''}`}
                    onClick={() => setPreview({ championId: champion.id, num: s.num, name: s.name })}
                  >
                    <img src={skinLoadingUrl(champion.id, s.num)} alt="" loading="lazy" />
                    <span>{s.name}</span>
                  </button>
                );
              })}
              {skins.length === 0 && <p className="bp-empty">Carregando skins</p>}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};

export default BannerPicker;
