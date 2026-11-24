import React from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { FaUserPlus, FaEye } from 'react-icons/fa';
import { DEFAULT_AVATAR } from '../api';
import '../styles/UserPopover.css';

const UserPopover = ({ user, position, onClose, onAddFriend }) => {
  if (!user) return null;

  return (
    <>
      <div className="popover-overlay" onClick={onClose}></div>
      <motion.div
        className="user-popover"
        style={{ top: position.y, left: position.x }}
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.9 }}
        transition={{ duration: 0.2 }}
      >
        <div className="popover-header">
          <img src={user.avatarUrl || DEFAULT_AVATAR} alt={user.nickname} />
          <h3>{user.nickname}</h3>
        </div>
        <div className="popover-actions">
          <Link to={`/profile/${user.uid}`} className="popover-button" onClick={onClose}>
            <FaEye /> Ver Perfil
          </Link>
          <button className="popover-button" onClick={() => { onAddFriend(user.uid); onClose(); }}>
            <FaUserPlus /> Adicionar Amigo
          </button>
        </div>
      </motion.div>
    </>
  );
};
export default UserPopover;