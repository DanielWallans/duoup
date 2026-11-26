import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'react-toastify';
import { FaHeart, FaRegHeart, FaRegComment, FaImage, FaTimes, FaTrash, FaChevronLeft, FaChevronRight, FaEllipsisH, FaFlag, FaBan, FaCamera, FaTools, FaCrosshairs } from 'react-icons/fa';
import Burst from './Burst';
import { supabase } from '../supabase';
import {
  getFeed, getPost, createPost, deletePost, setLike, getComments, addComment, deleteComment,
  uploadPostImage, timeAgo, DEFAULT_AVATAR, FEED_PAGE,
  reportContent, REPORT_REASONS, setBlocked as saveBlocked,
} from '../api';
import useBlocked from '../useBlocked';
import { confirmDialog } from './Dialog';
import '../styles/Feed.css';

const EASE = [0.7, 0, 0.2, 1];
const MAX_IMAGES = 4;
const MAX_BODY = 2000;

// ---------------------------------------------------------------- autor
const Author = ({ author, createdAt }) => (
  <div className="fd-author">
    <Link to={`/profile/${author?.uid}`} className="fd-avatar"><img src={author?.avatarImageUrl || DEFAULT_AVATAR} alt="" /></Link>
    <div>
      <Link to={`/profile/${author?.uid}`} className="fd-name">{author?.nickname || 'Invocador'}</Link>
      <span className="fd-meta">
        {author?.eloSoloQ && author.eloSoloQ !== 'Sem elo' ? `${author.eloSoloQ} · ` : ''}
        {timeAgo(createdAt)}
      </span>
    </div>
  </div>
);

// ---------------------------------------------------------------- denúncia
const REPORT_KIND_LABEL = { post: 'post', comment: 'comentário', message: 'mensagem' };

// usado também pelo chat geral (kind "message")
export const ReportDialog = ({ target, onClose }) => {
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = async (e) => {
    e.preventDefault();
    if (!reason) return;
    setSending(true);
    try {
      await reportContent(target.kind, target.id, reason, details);
      toast.success('Denúncia enviada. Obrigado por manter o DuoUp limpo.');
      onClose();
    } catch (err) {
      toast.error(err.message || 'Não foi possível enviar a denúncia.');
      setSending(false);
    }
  };

  return (
    <motion.div className="fd-modal-overlay" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.form
        className="fd-modal hx-panel"
        onSubmit={send}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="fd-report-title"
        initial={{ y: 24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 24, opacity: 0 }}
        transition={{ duration: 0.3, ease: EASE }}
      >
        <h3 id="fd-report-title">Denunciar {REPORT_KIND_LABEL[target.kind] || 'conteúdo'}</h3>
        <p className="fd-muted">Com 3 denúncias de pessoas diferentes, o conteúdo sai do ar até a moderação analisar.</p>
        <div className="fd-reasons" role="radiogroup">
          {REPORT_REASONS.map((r) => (
            <button key={r.id} type="button" role="radio" aria-checked={reason === r.id} className={`fd-reason ${reason === r.id ? 'on' : ''}`} onClick={() => setReason(r.id)}>
              {r.label}
            </button>
          ))}
        </div>
        <textarea value={details} onChange={(e) => setDetails(e.target.value.slice(0, 300))} placeholder="Quer contar mais? (opcional)" rows={2} />
        <div className="fd-modal-actions">
          <button type="button" className="fd-link-btn" onClick={onClose}>Cancelar</button>
          <button className="hx-button" disabled={!reason || sending}>{sending ? 'Enviando' : 'Enviar denúncia'}</button>
        </div>
      </motion.form>
    </motion.div>
  );
};

// menu "..." de um post de outra pessoa
const PostMenu = ({ post, onReport, onBlock }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="fd-menu" ref={ref}>
      <button className="fd-icon-btn" onClick={() => setOpen(!open)} aria-label="Mais opções" aria-expanded={open}><FaEllipsisH /></button>
      <AnimatePresence>
        {open && (
          <motion.div className="fd-menu-list" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }}>
            <button onClick={() => { setOpen(false); onReport(); }}><FaFlag /> Denunciar post</button>
            <button onClick={() => { setOpen(false); onBlock(); }}><FaBan /> Bloquear {post.author?.nickname || 'jogador'}</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

// ---------------------------------------------------------------- composer
const Composer = ({ user, onPosted }) => {
  const [body, setBody] = useState('');
  const [files, setFiles] = useState([]); // { file, url }
  const [sending, setSending] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const addFiles = (list) => {
    const imgs = Array.from(list).filter((f) => f.type.startsWith('image/'));
    if (!imgs.length) return;
    setFiles((prev) => {
      const room = MAX_IMAGES - prev.length;
      if (imgs.length > room) toast.info(`Cada post aceita até ${MAX_IMAGES} prints.`);
      return [...prev, ...imgs.slice(0, room).map((file) => ({ file, url: URL.createObjectURL(file) }))];
    });
  };

  const removeFile = (i) => setFiles((prev) => {
    URL.revokeObjectURL(prev[i].url);
    return prev.filter((_, j) => j !== i);
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!body.trim() && !files.length) return;
    setSending(true);
    try {
      const urls = await Promise.all(files.map((f) => uploadPostImage(user.uid, f.file)));
      await createPost(user.uid, body, urls);
      files.forEach((f) => URL.revokeObjectURL(f.url));
      setBody('');
      setFiles([]);
      onPosted();
    } catch (err) {
      console.error(err);
      toast.error(err.message || 'Não foi possível publicar.');
    } finally {
      setSending(false);
    }
  };

  return (
    <form
      className={`fd-composer ${dragging ? 'dragging' : ''}`}
      onSubmit={submit}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
    >
      <div className="fd-composer-row">
        <div className="fd-avatar"><img src={user.avatarImageUrl || DEFAULT_AVATAR} alt="" /></div>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value.slice(0, MAX_BODY))}
          onPaste={(e) => e.clipboardData.files.length && addFiles(e.clipboardData.files)}
          placeholder="Mostre aquele pentakill, a build que deu certo ou chame alguém pra jogar. Cole ou arraste prints aqui."
          rows={3}
        />
      </div>

      <AnimatePresence>
        {files.length > 0 && (
          <motion.div className="fd-previews" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
            {files.map((f, i) => (
              <div key={f.url} className="fd-preview">
                <img src={f.url} alt="" />
                <button type="button" onClick={() => removeFile(i)} aria-label="Remover imagem"><FaTimes /></button>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="fd-composer-bar">
        <button type="button" className="fd-attach" onClick={() => inputRef.current?.click()} disabled={files.length >= MAX_IMAGES}>
          <FaImage /> Prints <small>{files.length}/{MAX_IMAGES}</small>
        </button>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
        <span className="fd-count">{body.length > MAX_BODY - 200 ? `${MAX_BODY - body.length}` : ''}</span>
        <button className="hx-button fd-publish" disabled={sending || (!body.trim() && !files.length)}>
          {sending ? (files.length ? 'Enviando prints' : 'Publicando') : 'Publicar'}
        </button>
      </div>
    </form>
  );
};

// ---------------------------------------------------------------- galeria + lightbox
const ImageGrid = ({ images, onOpen }) => (
  <div className={`fd-grid n${images.length}`}>
    {images.map((src, i) => (
      <button key={src} type="button" className="fd-grid-item" onClick={() => onOpen(i)}>
        <img src={src} alt={`Print ${i + 1}`} loading="lazy" />
      </button>
    ))}
  </div>
);

const Lightbox = ({ images, index, onClose, onMove }) => {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onMove(1);
      if (e.key === 'ArrowLeft') onMove(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onMove]);

  return (
    <motion.div className="fd-lightbox" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <AnimatePresence mode="wait">
        <motion.img
          key={images[index]}
          src={images[index]}
          alt=""
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, scale: 0.94 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.25, ease: EASE }}
        />
      </AnimatePresence>
      {images.length > 1 && (
        <>
          <button className="fd-lb-nav prev" onClick={(e) => { e.stopPropagation(); onMove(-1); }} aria-label="Anterior"><FaChevronLeft /></button>
          <button className="fd-lb-nav next" onClick={(e) => { e.stopPropagation(); onMove(1); }} aria-label="Próxima"><FaChevronRight /></button>
          <span className="fd-lb-count">{index + 1} / {images.length}</span>
        </>
      )}
      <button className="fd-lb-close" onClick={onClose} aria-label="Fechar"><FaTimes /></button>
    </motion.div>
  );
};

// ---------------------------------------------------------------- comentários
const Comments = ({ post, user, onCountChange, blocked, onReport }) => {
  const [list, setList] = useState(null);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // ref para não recarregar os comentários a cada render do post
  const countRef = useRef(onCountChange);
  countRef.current = onCountChange;

  const load = useCallback(async () => {
    try {
      const rows = await getComments(post.id);
      setList(rows);
      countRef.current(rows.length);
    } catch (err) { console.error(err); }
  }, [post.id]);

  useEffect(() => { load(); }, [load]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      await addComment(post.id, user.uid, text);
      setText('');
      await load();
    } catch (err) {
      toast.error(err.message || 'Não foi possível comentar.');
    } finally {
      setSending(false);
    }
  };

  const visible = (list || []).filter((c) => !blocked?.has(c.userId));

  const remove = async (id) => {
    try { await deleteComment(id); await load(); } catch { toast.error('Não foi possível apagar o comentário.'); }
  };

  return (
    <motion.div className="fd-comments" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
      {list === null ? <p className="fd-muted">Carregando comentários</p> : visible.length === 0 ? <p className="fd-muted">Ninguém comentou ainda.</p> : (
        <ul>
          {visible.map((c) => (
            <li key={c.id}>
              <Link to={`/profile/${c.author?.uid}`} className="fd-avatar sm"><img src={c.author?.avatarImageUrl || DEFAULT_AVATAR} alt="" /></Link>
              <div className="fd-comment-body">
                <span><Link to={`/profile/${c.author?.uid}`} className="fd-name">{c.author?.nickname}</Link> <small>{timeAgo(c.createdAt)}</small></span>
                <p>{c.body}</p>
              </div>
              {user && (user.uid === c.userId || user.uid === post.userId) ? (
                <button className="fd-icon-btn" onClick={() => remove(c.id)} aria-label="Apagar comentário"><FaTrash /></button>
              ) : user && (
                <button className="fd-icon-btn" onClick={() => onReport({ kind: 'comment', id: c.id })} aria-label="Denunciar comentário" title="Denunciar"><FaFlag /></button>
              )}
            </li>
          ))}
        </ul>
      )}
      {user ? (
        <form className="fd-comment-form" onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} placeholder="Escreva um comentário" />
          <button className="hx-button" disabled={sending || !text.trim()}>Enviar</button>
        </form>
      ) : (
        <p className="fd-muted"><Link to="/login">Entre</Link> para comentar.</p>
      )}
    </motion.div>
  );
};

// ---------------------------------------------------------------- post
const PostCard = ({ post, user, onChange, onDeleted, index, blocked, onReport, onBlock, openComments = false }) => {
  const [showComments, setShowComments] = useState(openComments);
  const [lightbox, setLightbox] = useState(null);
  const [burst, setBurst] = useState(0);

  const toggleLike = async () => {
    if (!user) return toast.info('Entre na sua conta para curtir.');
    const like = !post.liked;
    onChange({ ...post, liked: like, likes: post.likes + (like ? 1 : -1) }); // otimista
    if (like) setBurst((b) => b + 1);
    try {
      await setLike(post.id, user.uid, like);
    } catch {
      onChange(post);
      toast.error('Não foi possível curtir.');
    }
  };

  const remove = async () => {
    if (!(await confirmDialog({ title: 'Apagar este post?', message: 'O post, as curtidas e os comentários somem do Feed.', confirmLabel: 'Apagar', danger: true }))) return;
    try { await deletePost(post.id); onDeleted(post.id); } catch { toast.error('Não foi possível apagar o post.'); }
  };

  const setCommentCount = (n) => onChange((p) => ({ ...p, comments: n }));

  return (
    <motion.article
      className="fd-post"
      layout="position"
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.5, ease: EASE, delay: Math.min(index, 6) * 0.05 }}
    >
      <header className="fd-post-head">
        <Author author={post.author} createdAt={post.createdAt} />
        {user?.uid === post.userId ? (
          <button className="fd-icon-btn" onClick={remove} aria-label="Apagar post"><FaTrash /></button>
        ) : user && (
          <PostMenu post={post} onReport={() => onReport({ kind: 'post', id: post.id })} onBlock={() => onBlock(post.author)} />
        )}
      </header>

      {post.body && <p className="fd-body">{post.body}</p>}
      {post.images.length > 0 && <ImageGrid images={post.images} onOpen={setLightbox} />}

      <footer className="fd-actions">
        <button className={`fd-like ${post.liked ? 'on' : ''}`} onClick={toggleLike} aria-pressed={post.liked}>
          <span className="fd-heart">
            {post.liked ? <FaHeart key={burst} className={burst ? 'icon-pop' : undefined} /> : <FaRegHeart />}
            <Burst trigger={post.liked ? burst : 0} color="var(--ember)" />
          </span>
          {post.likes > 0 && post.likes}
        </button>
        <button className={`fd-comment-btn ${showComments ? 'on' : ''}`} onClick={() => setShowComments(!showComments)}>
          <FaRegComment /> {post.comments > 0 ? post.comments : 'Comentar'}
        </button>
      </footer>

      <AnimatePresence>{showComments && <Comments post={post} user={user} onCountChange={setCommentCount} blocked={blocked} onReport={onReport} />}</AnimatePresence>

      <AnimatePresence>
        {lightbox !== null && (
          <Lightbox
            images={post.images}
            index={lightbox}
            onClose={() => setLightbox(null)}
            onMove={(d) => setLightbox((i) => (i + d + post.images.length) % post.images.length)}
          />
        )}
      </AnimatePresence>
    </motion.article>
  );
};

// ---------------------------------------------------------------- feed
const Feed = ({ user }) => {
  const [posts, setPosts] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [fresh, setFresh] = useState(0); // posts novos de outras pessoas
  const myId = user?.uid;
  const blocked = useBlocked(myId);
  const [reporting, setReporting] = useState(null); // { kind, id }

  // post aberto por uma notificação (/home?post=ID): aparece no topo com os comentários abertos
  const [searchParams, setSearchParams] = useSearchParams();
  const focusId = Number(searchParams.get('post')) || null;
  const [focused, setFocused] = useState(undefined); // undefined = carregando, null = não existe mais
  const focusRef = useRef(null);
  useEffect(() => {
    if (!focusId) { setFocused(undefined); return undefined; }
    let alive = true;
    setFocused(undefined);
    getPost(focusId, myId)
      .then((p) => { if (alive) setFocused(p || null); })
      .catch(() => { if (alive) setFocused(null); });
    return () => { alive = false; };
  }, [focusId, myId]);
  useEffect(() => {
    if (focusId && focused !== undefined) focusRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [focusId, focused]);
  const closeFocus = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('post');
    setSearchParams(next, { replace: true });
  };
  const updateFocused = useCallback((next) => {
    setFocused((p) => (typeof next === 'function' ? next(p) : next));
  }, []);

  const block = async (author) => {
    if (!author?.uid) return;
    const name = author.nickname || 'este jogador';
    if (!(await confirmDialog({
      title: `Bloquear ${name}?`,
      message: 'Você não verá mais os posts e comentários dessa pessoa, e vocês não cairão juntos na fila. Dá para desbloquear no seu perfil.',
      confirmLabel: 'Bloquear',
      danger: true,
    }))) return;
    try {
      await saveBlocked(myId, author.uid, true);
      toast.success(`${author.nickname || 'Jogador'} bloqueado.`);
    } catch (err) {
      toast.error(err.message || 'Não foi possível bloquear.');
    }
  };

  const visiblePosts = posts?.filter((p) => !blocked.has(p.userId));

  const loadFirst = useCallback(async () => {
    try {
      const page = await getFeed(myId);
      setPosts(page);
      setHasMore(page.length === FEED_PAGE);
      setFresh(0);
    } catch (err) {
      console.error(err);
      setPosts([]);
      toast.error('Não foi possível carregar o feed.', { toastId: 'feed-error' });
    }
  }, [myId]);

  useEffect(() => { loadFirst(); }, [loadFirst]);

  // tempo real: avisa posts novos, atualiza contadores de curtidas e comentários
  useEffect(() => {
    const refreshPost = async (postId) => {
      const p = await getPost(postId, myId).catch(() => null);
      if (p) setPosts((list) => list?.map((x) => (x.id === postId ? { ...p, liked: x.liked } : x)));
    };
    const ch = supabase
      .channel('taverna-feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'posts' }, (pl) => {
        if (pl.new.user_id === myId) loadFirst();
        else setFresh((n) => n + 1);
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'posts' }, (pl) => {
        setPosts((list) => list?.filter((x) => x.id !== pl.old.id));
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'post_likes' }, (pl) => {
        const id = (pl.new && pl.new.post_id) || (pl.old && pl.old.post_id);
        if (id) refreshPost(id);
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'post_comments' }, (pl) => refreshPost(pl.new.post_id))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [myId, loadFirst]);

  const loadMore = async () => {
    if (!posts?.length) return;
    setLoadingMore(true);
    try {
      const page = await getFeed(myId, posts[posts.length - 1].createdAt);
      setPosts((list) => [...list, ...page.filter((p) => !list.some((x) => x.id === p.id))]);
      setHasMore(page.length === FEED_PAGE);
    } finally {
      setLoadingMore(false);
    }
  };

  // cada post recebe um atualizador que aceita valor ou função (p => novo p)
  const updaterFor = useCallback((id) => (next) => {
    setPosts((list) => list.map((p) => (p.id === id ? (typeof next === 'function' ? next(p) : next) : p)));
  }, []);

  return (
    <div className="fd">
      {user ? <Composer user={user} onPosted={loadFirst} /> : (
        <div className="fd-guest"><Link to="/login" className="hx-button">Entre para postar no Feed</Link></div>
      )}

      {focusId && (
        <section className="fd-focus" ref={focusRef} aria-label="Post da notificação">
          <div className="fd-focus-head">
            <span>Post da notificação</span>
            <button className="fd-focus-close" onClick={closeFocus}><FaTimes /> Voltar ao Feed</button>
          </div>
          {focused === undefined && <div className="fd-skeleton" />}
          {focused === null && <p className="fd-focus-gone">Este post foi apagado ou não está mais disponível.</p>}
          {focused && (
            <PostCard
              post={focused}
              user={user}
              index={0}
              blocked={blocked}
              onReport={setReporting}
              onBlock={block}
              onChange={updateFocused}
              onDeleted={() => setFocused(null)}
              openComments
            />
          )}
        </section>
      )}

      <AnimatePresence>
        {fresh > 0 && (
          <motion.button className="fd-fresh" onClick={() => { loadFirst(); window.scrollTo({ top: 0, behavior: 'smooth' }); }} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -20, opacity: 0 }}>
            {fresh === 1 ? '1 post novo' : `${fresh} posts novos`}
          </motion.button>
        )}
      </AnimatePresence>

      {posts === null ? (
        <div className="fd-skeletons">{[0, 1, 2].map((i) => <div key={i} className="fd-skeleton" />)}</div>
      ) : visiblePosts.length === 0 ? (
        <div className="fd-empty">
          <span className="fd-empty-mark" aria-hidden="true" />
          <h3>O Feed está em silêncio</h3>
          <p>Seja o primeiro: poste um print da sua melhor jogada ou chame a galera para um duo.</p>
          <div className="fd-empty-ideas">
            <span><FaCamera /> O pentakill de ontem</span>
            <span><FaTools /> A build que salvou a partida</span>
            <span><FaCrosshairs /> "Procuro suporte Ouro pra hoje à noite"</span>
          </div>
          <Link to="/fila" className="hx-button ghost fd-empty-cta">Ou entre direto na fila de duo</Link>
        </div>
      ) : (
        <AnimatePresence initial={false}>
          {visiblePosts.map((p, i) => (
            <PostCard key={p.id} post={p} user={user} index={i} blocked={blocked} onReport={setReporting} onBlock={block} onChange={updaterFor(p.id)} onDeleted={(id) => setPosts((list) => list.filter((x) => x.id !== id))} />
          ))}
        </AnimatePresence>
      )}

      {posts?.length > 0 && hasMore && (
        <button className="fd-more" onClick={loadMore} disabled={loadingMore}>{loadingMore ? 'Carregando' : 'Ver posts anteriores'}</button>
      )}
      {posts?.length > 0 && !hasMore && <p className="fd-end">Você chegou ao começo do Feed.</p>}

      <AnimatePresence>{reporting && <ReportDialog target={reporting} onClose={() => setReporting(null)} />}</AnimatePresence>
    </div>
  );
};

export default Feed;
