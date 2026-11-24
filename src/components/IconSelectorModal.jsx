import React, { useState, useEffect, useMemo } from 'react';
import Modal from 'react-modal';
import '../styles/IconSelectorModal.css';

const IconSelectorModal = ({ isOpen, onRequestClose, onIconSelect }) => {
  const [icons, setIcons] = useState([]);
  // 1. NOVO ESTADO: Para guardar o termo da busca
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (isOpen && icons.length === 0) {
      setLoading(true);
      fetch('https://ddragon.leagueoflegends.com/cdn/14.10.1/data/en_US/profileicon.json')
        .then(res => res.json())
        .then(data => {
          const iconArray = Object.values(data.data).map(iconInfo => ({
            id: iconInfo.id,
            imageUrl: `https://ddragon.leagueoflegends.com/cdn/14.10.1/img/profileicon/${iconInfo.id}.png`
          }));
          setIcons(iconArray.reverse());
          setLoading(false);
        })
        .catch(err => {
          console.error("Erro ao buscar ícones:", err);
          setLoading(false);
        });
    }
  }, [isOpen, icons.length]);
  
  // 2. LÓGICA DE FILTRO ATUALIZADA
  // useMemo garante que o filtro só rode quando a lista de ícones ou o termo da busca mudar, otimizando a performance.
  const filteredIcons = useMemo(() => {
    if (!searchTerm) {
      return icons; // Se a busca estiver vazia, retorna todos os ícones
    }
    // Filtra os ícones cujo ID (convertido para string) inclui o termo da busca
    return icons.filter(icon => icon.id.toString().includes(searchTerm));
  }, [icons, searchTerm]);

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={onRequestClose}
      className="icon-selector-modal"
      overlayClassName="icon-selector-overlay"
    >
      <div className="icon-modal-header">
        <h2>Escolha um Ícone de Invocador</h2>
        {/* 3. NOVO INPUT: A barra de busca */}
        <div className="search-bar-container">
            <input 
                type="text"
                placeholder="Buscar por ID do ícone..."
                className="icon-search-bar"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
            />
        </div>
        <button onClick={onRequestClose} className="close-button">&times;</button>
      </div>
      <div className="icon-grid">
        {loading ? (
          <p>Carregando ícones...</p>
        ) : (
          filteredIcons.map(icon => (
            <button key={icon.id} className="icon-button" onClick={() => onIconSelect(icon.imageUrl)}>
              <img src={icon.imageUrl} alt={`Ícone ${icon.id}`} />
            </button>
          ))
        )}
      </div>
    </Modal>
  );
};

export default IconSelectorModal;