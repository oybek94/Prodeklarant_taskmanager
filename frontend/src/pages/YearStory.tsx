import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { StorySlide } from '../components/year/StorySlides';
import { StoryGoal } from '../components/year/StoryGoal';
import { markStorySeen, SLIDE_COLORS, slideMs, slidesOf, type YearReview } from '../components/year/slides';
import { useStory } from '../components/year/useStory';
import { useAuth } from '../contexts/AuthContext';
import apiClient from '../lib/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import '../components/year/story.css';

const STAGE = 'story-stage relative h-full w-full overflow-hidden sm:h-[min(844px,calc(100%-32px))] sm:w-[min(390px,calc((100dvh-32px)*0.5))] sm:min-w-[320px] sm:rounded-[20px]';
const BAR_BUTTON = 'flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl';
const ARROW = 'hidden h-14 w-14 flex-none cursor-pointer items-center justify-center rounded-full bg-[#FFFFFF] text-[#062B52] transition-opacity hover:opacity-90 disabled:invisible sm:flex';

const Backdrop = ({ children }: { children: ReactNode }) => (
  <main className="h-viewport flex items-center justify-center gap-9 bg-[#041A33]">{children}</main>
);

interface PlayerProps {
  review: YearReview;
  userId: number;
  preview: boolean;
  onGoalSaved: (goal: number) => void;
  onClose: () => void;
}

function Player({ review, userId, preview, onGoalSaved, onClose }: PlayerProps) {
  const slides = useMemo(() => slidesOf(review), [review]);
  const msOf = useCallback((i: number) => slideMs(slides[i], review), [slides, review]);
  const { index, playing, running, go, zone, toggle } = useStory(slides.length, msOf);
  const slide = slides[index];
  const { background, ink } = SLIDE_COLORS[slide];
  const last = slides.length - 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose(); return; }
      if (e.target instanceof HTMLInputElement) return; // maqsad raqamida o'qlar kursorni yurgizadi
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onClose]);

  return (
    <Backdrop>
      <button type="button" aria-label="Oldingi istoriya" disabled={index === 0} onClick={() => go(-1)} className={ARROW}><Icon icon="solar:alt-arrow-left-bold" className="h-7 w-7" aria-hidden="true" /></button>
      <div className={STAGE} style={{ background, color: ink }}>
        <div key={slide} className={`absolute inset-0 flex flex-col gap-[min(24px,2.6cqh)] pt-[max(76px,11.4cqh)] ${slide === 'team' ? '' : 'pb-[max(20px,3.6cqh)]'}`}>
          {slide === 'goal' ? <StoryGoal review={review} userId={userId} preview={preview} onSaved={onGoalSaved} onDone={onClose} /> : <StorySlide slide={slide} review={review} />}
          {slide === 'intro' && (
            <div className="relative z-[3] flex-none px-5">
              <button type="button" onClick={() => go(1)} className="h-[58px] w-full cursor-pointer rounded-2xl bg-[#FFCB57] text-lg font-bold text-[#062B52] transition-colors hover:bg-[#FFD980]">Boshlash</button>
            </div>
          )}
        </div>

        {/* Tugmalar ustida emas, ostida: maqsad va "Boshlash" bosiladigan bo'lib qoladi */}
        <button type="button" tabIndex={-1} aria-hidden="true" {...zone(-1)} className="absolute inset-y-0 left-0 z-[2] w-[32%] cursor-pointer bg-transparent" style={{ WebkitTapHighlightColor: 'transparent' }} />
        <button type="button" tabIndex={-1} aria-hidden="true" {...zone(1)} className="absolute inset-y-0 right-0 z-[2] w-[68%] cursor-pointer bg-transparent" style={{ WebkitTapHighlightColor: 'transparent' }} />

        <div className="absolute inset-x-3 top-3 z-[4] flex flex-col gap-1.5">
          <div aria-hidden="true" className="flex gap-1">
            {slides.map((name, i) => (
              <span key={name} className="relative h-1 flex-1 overflow-hidden rounded-full">
                <span className="absolute inset-0 opacity-30" style={{ background: ink }} />
                {i <= index && (
                  <span
                    key={i === index ? 'now' : 'done'}
                    className={`absolute inset-0 rounded-full ${i === index && i > 0 && i < last ? 'story-fill' : ''}`}
                    style={{ background: ink, animationPlayState: running ? 'running' : 'paused', '--story-ms': `${slideMs(name, review)}ms` } as CSSProperties}
                  />
                )}
              </span>
            ))}
          </div>
          <div className="flex h-11 items-center justify-between pl-2">
            <span className="text-[15px] font-semibold">{review.year}-yilim <span className="sr-only" aria-live="polite">{index + 1}-istoriya, jami {slides.length} ta</span></span>
            <div className="flex">
              {index > 0 && index < last && (
                <button type="button" aria-label={playing ? "To'xtatib turish" : 'Davom ettirish'} onClick={toggle} className={BAR_BUTTON}><Icon icon={playing ? 'solar:pause-bold' : 'solar:play-bold'} className="h-[22px] w-[22px]" aria-hidden="true" /></button>
              )}
              <button type="button" aria-label="Yopish" onClick={onClose} className={BAR_BUTTON}>
                <svg width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d="M4 4l14 14M18 4L4 18" /></svg>
              </button>
            </div>
          </div>
        </div>
      </div>
      <button type="button" aria-label="Keyingi istoriya" disabled={index === last} onClick={() => go(1)} className={ARROW}><Icon icon="solar:alt-arrow-right-bold" className="h-7 w-7" aria-hidden="true" /></button>
    </Backdrop>
  );
}

/** Yil yakuni istoriyasi: xodimga o'ziniki (/yilim), direktorga oldindan ko'rish (/yilim/:id) */
export default function YearStory() {
  const { user } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const admin = user?.role === 'ADMIN';
  const userId = admin ? Number(id) : user?.id;
  const [review, setReview] = useState<YearReview>();
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!userId) return;
    let stale = false;
    setError(undefined);
    apiClient.get<YearReview>(`/year-review/${userId}`)
      .then(({ data }) => {
        if (stale) return;
        setReview(data);
        if (!admin) markStorySeen(data.year);
      })
      .catch((reason) => { if (!stale) setError(apiErrorMessage(reason, 'Yil yakuni yuklanmadi')); });
    return () => { stale = true; };
  }, [userId, admin, attempt]);

  const direct = location.key === 'default'; // havola to'g'ridan-to'g'ri ochilgan, orqada sahifa yo'q
  const close = useCallback(() => { if (direct) navigate(admin ? '/yil-yakuni' : '/profile'); else navigate(-1); }, [direct, admin, navigate]);

  if (admin && !userId) return <Navigate to="/yil-yakuni" replace />;
  if (review && userId) return <Player review={review} userId={userId} preview={admin} onGoalSaved={(goal) => setReview({ ...review, goal })} onClose={close} />;
  return (
    <Backdrop>
      {error ? (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-5 p-6 text-center text-[#FFFFFF]">
          <p className="m-0 text-lg font-medium">{error}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="h-12 cursor-pointer rounded-xl bg-[#FFCB57] px-6 font-bold text-[#062B52] transition-colors hover:bg-[#FFD980]">Qayta urinish</button>
            <button type="button" onClick={close} className="h-12 cursor-pointer rounded-xl border border-[#5B7FA6] px-6 font-semibold text-[#FFFFFF] transition-colors hover:bg-[#0B3766]">Yopish</button>
          </div>
        </div>
      ) : <Icon icon="solar:refresh-bold-duotone" role="status" aria-label="Yuklanmoqda" className="h-8 w-8 animate-spin text-[#FFFFFF]" />}
    </Backdrop>
  );
}
