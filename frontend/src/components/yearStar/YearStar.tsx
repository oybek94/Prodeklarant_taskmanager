import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { useReducedMotion } from 'framer-motion';
import medalImage from '../../assets/medals/Yil_Deklaranti.png';
import { useDialog } from '../common/useDialog';
import { laurel, rosette } from './art';
import { createCurtain, type PaintCurtain } from './curtain';
import { startFoil, type Foil } from './foil';
import { createStarSound } from './sound';
import { LETTER_FROM, LETTER_STEP, nameSize, spaced } from './text';
import './year-star.css';

const FONT = 'https://fonts.googleapis.com/css2?family=Bodoni+Moda:ital,opsz,wght@0,6..96,700;1,6..96,500&display=swap';
/** Medal tushadigan soniya: tarelka zarbasi */
const LAND = 3.2;
const COUNT_FROM = 6.41;
const COUNT_TO = 8.07;
/** Medal ustidagi yaltirashlar: chapdan %, tepadan %, soniya */
const GLINTS = [[50, 14, 3.55], [30, 25, 3.8], [71, 26, 4.05], [12, 52, 4.3], [88, 50, 4.55], [27, 80, 4.85], [73, 79, 5.1], [50, 96, 5.4]];
const LAUREL = laurel();
const ROSETTE = rosette(0.42);
const ROSETTE_BACK = rosette(-0.42);

const clamp = (x: number) => Math.min(1, Math.max(0, x));
const Gem = () => <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 0L20 10 10 20 0 10z" fill="#0E6F80" /><path d="M10 0L14 10 10 20 6 10z" fill="#7FE3F0" /></svg>;

/** `run` — nechanchi ochilish, 0 — hali yopiq */
function Curtain({ run, calm }: { run: number; calm: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const painter = useRef<PaintCurtain | null>(null);
  const [plain, setPlain] = useState(false);

  useEffect(() => {
    painter.current = canvasRef.current && createCurtain(canvasRef.current);
    if (!painter.current) setPlain(true);
  }, []);

  useEffect(() => {
    const paint = painter.current;
    if (!paint) return;
    if (calm) {
      const still = () => paint(1, 0, 0);
      still();
      window.addEventListener('resize', still);
      return () => window.removeEventListener('resize', still);
    }
    const began = performance.now();
    let last = 0;
    let frame = 0;
    const tick = (now: number) => {
      const t = run > 0 ? (now - began) / 1000 : 0;
      if (t > LAND + 0.2) return;
      frame = requestAnimationFrame(tick);
      // Yopiq turganda mato sekin tebranadi: sekundiga 30 kadr yetadi
      if (run === 0 && now - last < 30) return;
      last = now;
      const focus = clamp(t / 0.7);
      paint((now / 1000) % 1000, clamp((t - 0.95) / 2.2), focus * focus * (3 - 2 * focus));
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [run, calm]);

  return <canvas ref={canvasRef} aria-hidden="true" className={`ys-curtain ${plain ? 'ys-curtain-plain' : ''}`} />;
}

interface SceneProps extends Omit<YearStarProps, 'onClose'> {
  open: boolean;
  calm: boolean;
  onRing: () => void;
  onDone: () => void;
  onReplay: () => void;
}

function Scene({ name, year, cashBonus, xpBonus, open, calm, onRing, onDone, onReplay }: SceneProps) {
  const foilRef = useRef<HTMLCanvasElement>(null);
  const foil = useRef<Foil | null>(null);
  const moving = open && !calm;
  const [cash, setCash] = useState(moving ? 0 : cashBonus);

  useEffect(() => {
    if (!moving || !foilRef.current) return;
    const gold = startFoil(foilRef.current);
    foil.current = gold;
    const corners = () => { gold.burst(0.22, 0.8, 60, 13); gold.burst(0.78, 0.8, 60, 13); };
    // Zar orkestrning kuchli zarblarida sochiladi, pul katta akkordda to'liq sanaladi
    const timers = ([
      [LAND, () => gold.burst(0.5, 0.34, 130, 15)],
      [5.53, () => gold.burst(0.5, 0.6, 70, 11)],
      [COUNT_TO, corners],
      [15.81, corners],
    ] as const).map(([second, run]) => window.setTimeout(run, second * 1000));

    const began = performance.now();
    let frame = 0;
    const count = (now: number) => {
      const part = clamp(((now - began) / 1000 - COUNT_FROM) / (COUNT_TO - COUNT_FROM));
      setCash(part === 1 ? cashBonus : Math.round((cashBonus * (1 - (1 - part) ** 3)) / 10000) * 10000);
      if (part < 1) frame = requestAnimationFrame(count);
    };
    frame = requestAnimationFrame(count);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      cancelAnimationFrame(frame);
      gold.stop();
      foil.current = null;
    };
  }, [moving, cashBonus]);

  const words = name.trim().split(/\s+/);
  const before = (index: number) => words.slice(0, index).reduce((sum, word) => sum + [...word].length, 0);

  return (
    <div className="ys-scene">
      <div className="ys-halo" aria-hidden="true">
        <div className="ys-glow" />
        <svg className="ys-rosette" viewBox="-500 -500 1000 1000"><path d={ROSETTE} fill="none" stroke="#F0D48A" strokeWidth="0.7" opacity="0.34" /></svg>
        <svg className="ys-rosette ys-rosette-back" viewBox="-500 -500 1000 1000"><path d={ROSETTE_BACK} fill="none" stroke="#8FB4FF" strokeWidth="0.7" opacity="0.34" /></svg>
      </div>
      <div className="ys-frame" aria-hidden="true" />
      <canvas ref={foilRef} className="ys-foil" aria-hidden="true" />

      <div className="ys-stack">
        <div className="ys-award">
          <svg className="ys-laurel" viewBox="-500 -500 1000 1000" aria-hidden="true">
            {LAUREL.map((part, i) => (
              <g key={i} className="ys-leaf" style={{ animationDelay: `${3.4 + i * 0.22}s` }}>
                <path d={part.light} fill="#FFE9A8" /><path d={part.dark} fill="#B98A32" /><path d={part.berry} fill="#46C4D6" />
              </g>
            ))}
          </svg>
          <div className="ys-hang">
            <div className="ys-tilt">
              <div className="ys-bar" aria-hidden="true"><Gem />{year && <span>{year}</span>}<Gem /></div>
              <button type="button" aria-label="Medalni jaranglatish" className="ys-medal" onClick={() => { onRing(); foil.current?.burst(0.5, 0.32, 36, 9); }}>
                <img src={medalImage} alt="" draggable={false} />
                <span className="ys-shine" aria-hidden="true" style={{ '--medal': `url("${medalImage}")` } as CSSProperties}><i /></span>
                {GLINTS.map(([x, y, second], i) => {
                  const size = i % 3 ? 7 : 10;
                  return (
                    <svg key={second} className="ys-glint" viewBox="-50 -50 100 100" aria-hidden="true" style={{ left: `${x}%`, top: `${y}%`, width: `${size}cqh`, height: `${size}cqh`, margin: `${size / -2}cqh 0 0 ${size / -2}cqh`, animationDelay: `${second}s` }}>
                      <path d="M0 -50C3 -8 8 -3 50 0 8 3 3 8 0 50 -3 8 -8 3 -50 0 -8 -3 -3 -8 0 -50z" fill="#FFFFFF" />
                    </svg>
                  );
                })}
              </button>
            </div>
          </div>
        </div>

        <div className="ys-who">
          <p className="ys-rank">Yil deklaranti</p>
          <h1 className="ys-name" aria-label={name} style={{ fontSize: nameSize(name) }}>
            {words.map((word, w) => (
              <span key={w} className="ys-word" aria-hidden="true">
                {[...word].map((letter, i) => <span key={i} className="ys-letter" style={{ animationDelay: `${(LETTER_FROM + (before(w) + i) * LETTER_STEP).toFixed(3)}s` }}>{letter}</span>)}
              </span>
            ))}
          </h1>
          <p className="ys-why">1-maydan 31-dekabrgacha hammadan ko'p XP to'pladingiz. Bu yil sizniki!</p>
        </div>

        <div className="ys-prizes">
          {cashBonus > 0 && <div><p className="ys-sum">{spaced(cash)} so'm</p><p className="ys-unit">mukofot puli</p></div>}
          {cashBonus > 0 && xpBonus > 0 && <span className="ys-rule" aria-hidden="true" />}
          {xpBonus > 0 && <div><p className="ys-sum"><i>+</i>{spaced(xpBonus)} XP</p><p className="ys-unit">reyting balli</p></div>}
        </div>

        <div className="ys-acts">
          <button type="button" className="ys-primary" onClick={onDone}>Davom etish</button>
          <button type="button" className="ys-quiet" onClick={onReplay}>Qayta ko'rish</button>
        </div>
      </div>
      <div className="ys-flash" aria-hidden="true" />
    </div>
  );
}

export interface YearStarProps {
  name: string;
  /** Medal davri: "2026". Noma'lum bo'lsa yil yozilmaydi */
  year: string | null;
  cashBonus: number;
  xpBonus: number;
  /** `seen` — parda ochilganmi. Ochilmagan bo'lsa keyingi kirishda yana chiqadi */
  onClose: (seen: boolean) => void;
}

/** Yilning bosh mukofoti: g'olib baxmal pardani o'zi ochadi, medal orkestr sadosi ostida tushadi */
export default function YearStar({ name, year, cashBonus, xpBonus, onClose }: YearStarProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const calm = useReducedMotion() ?? false;
  const [run, setRun] = useState(0);
  const [muted, setMuted] = useState(false);
  const [sound] = useState(createStarSound);
  const open = run > 0;

  useEffect(() => {
    sound.load();
    return () => sound.stop();
  }, [sound]);

  const close = useCallback(() => onClose(open), [onClose, open]);
  useDialog(dialogRef, { onClose: close });

  const raise = () => {
    sound.stop();
    sound.play('score', calm ? LAND : 0);
    setRun(run + 1);
    dialogRef.current?.focus({ preventScroll: true });
  };
  const toggleSound = () => {
    sound.setMuted(!muted);
    setMuted(!muted);
  };
  const tilt = (event: PointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage || calm || event.pointerType === 'touch') return;
    const box = stage.getBoundingClientRect();
    stage.style.setProperty('--tx', `${(((event.clientX - box.left) / box.width - 0.5) * 26).toFixed(1)}deg`);
    stage.style.setProperty('--ty', `${((0.4 - (event.clientY - box.top) / box.height) * 18).toFixed(1)}deg`);
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Yilning bosh mukofoti" tabIndex={-1} className="fixed inset-0 z-[9999] overflow-y-auto bg-[#050A1C] outline-none">
      <link rel="stylesheet" href={FONT} />
      <div ref={stageRef} className={`ys ${open ? 'ys-open' : ''}`} onPointerMove={tilt}>
        <Scene key={run} name={name} year={year} cashBonus={cashBonus} xpBonus={xpBonus} open={open} calm={calm} onRing={() => sound.play('ring')} onDone={close} onReplay={raise} />
        <Curtain run={run} calm={calm} />
        <div key={`intro-${run}`} className="ys-intro" aria-hidden={open}>
          <h1 className="ys-title">{year ? <><span className="ys-title-year">{year}<i>-</i>yilning</span> bosh mukofoti</> : 'Yilning bosh mukofoti'}</h1>
          <p className="ys-lead">{name}, pardani o'zingiz oching. Ovozni yoqib qo'ying.</p>
          <button type="button" className="ys-primary ys-raise" onClick={raise} disabled={open}>Pardani ochish</button>
        </div>
        <button type="button" className="ys-mute" aria-pressed={muted} aria-label="Ovozni o'chirish" onClick={toggleSound}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
            <path d={muted ? 'M16 9.5l5 5M21 9.5l-5 5' : 'M15.5 9a4 4 0 010 6M18.3 6.5a8 8 0 010 11'} />
          </svg>
        </button>
      </div>
    </div>
  );
}
