import type { CSSProperties, ReactNode } from 'react';
import { Icon } from '@iconify/react';
import { formatCount } from '../../lib/formatCount';
import { MEDAL_DETAILS } from '../../types/medals';
import { buildWall, digitPair, gridCols, toneAt } from './blocks';
import { countedSince, dayName, medalCount, medalPeriod, monthName, type Slide, type YearReview } from './slides';

const NAVY = '#062B52';
const BLUE = '#004E98';
const AMBER = '#FFCB57';
const WHITE = '#FFFFFF';

const BLUES = ['#8CC0EE', '#B7D8F5', '#6FAEE6', '#D3E7F9', '#9CCAF1'];
const AMBERS = [AMBER, '#F5B52E', '#FFD980'];
const MIDS = ['#5E93C4', '#7DABD4', '#4B82B5'];
const DEEPS = [BLUE, '#0B3F78', '#1D6DBB'];

/** "1 280" qator oxirida bo'linmaydi */
const num = (value: number): string => formatCount(value).replace(/\s/g, '\u00a0');

/** Ekranning eni va bo'yiga qarab: 390×844 da `px` ning o'zi chiqadi */
const size = (px: number, min = 0): CSSProperties => {
  const fluid = `min(${(px / 3.9).toFixed(2)}cqw, ${(px / 8.44).toFixed(2)}cqh)`;
  return { fontSize: min ? `max(${min}px, ${fluid})` : fluid };
};
const HEADING: CSSProperties = { ...size(30, 20), lineHeight: 1.15 };
const TEXT: CSSProperties = size(19, 15);

/** Ekrandagi eng katta yozuv: uzunroq bo'lsa kichrayadi, bir qatordan oshmaydi */
function Big({ children, letters = false, color }: { children: string; letters?: boolean; color?: string }) {
  const px = Math.min(164, ((letters ? 140 : 150) * 3.9) / children.length);
  return <span className="-ml-1 block whitespace-nowrap" style={{ ...size(px), lineHeight: 0.92, letterSpacing: '-0.05em', color }}>{children}</span>;
}

function Head({ big, title, text }: { big: ReactNode; title: string; text?: ReactNode }) {
  return (
    <div className="story-rise flex flex-none flex-col gap-[min(14px,1.6cqh)] px-5">
      <h1 className="m-0 flex flex-col gap-[min(10px,1.2cqh)] font-bold tracking-[-0.02em]">
        {big}
        <span className="text-balance" style={HEADING}>{title}</span>
      </h1>
      {text && <p className="m-0 text-pretty" style={TEXT}>{text}</p>}
    </div>
  );
}

/** Pastdagi rasm: qolgan joyni egallaydi, past ekranda siqiladi, matnni surib chiqarmaydi */
const Picture = ({ label, className = 'px-5', maxHeight, children }: { label: string; className?: string; maxHeight?: string; children: ReactNode }) => (
  <div role="img" aria-label={label} className={`story-rise story-rise-late mt-auto min-h-0 w-full flex-1 ${className}`} style={{ maxHeight }}>{children}</div>
);

const WALL_WIDTH = 350;
const WALL_HEIGHT = 420;

function WallPicture({ count, colors, label, aspect = 1.55, minCols = 8, className }: { count: number; colors: string[]; label: string; aspect?: number; minCols?: number; className?: string }) {
  const wall = buildWall(count, { width: WALL_WIDTH, maxHeight: WALL_HEIGHT, aspect, minCols, tones: colors.length });
  return (
    <Picture label={label} className={className} maxHeight={`${(wall.height / WALL_WIDTH) * 100}cqw`}>
      <svg viewBox={`0 0 ${wall.width} ${wall.height}`} preserveAspectRatio="none" className="block h-full w-full" aria-hidden="true">
        {wall.paths.map((d, i) => <path key={colors[i]} d={d} fill={colors[i]} />)}
      </svg>
    </Picture>
  );
}

function Intro({ review }: { review: YearReview }) {
  const year = String(review.year);
  // Uzun familiya o'rtasidan bo'linmasin
  const longest = Math.max(...review.name.split(/\s+/).map((word) => word.length + 1));
  return (
    <>
      <div aria-hidden="true" className="story-rise flex min-h-0 flex-1 flex-col gap-[min(22px,2.6cqh)] px-5" style={{ maxHeight: '80cqw' }}>
        {[{ pair: year.slice(0, 2), colors: BLUES }, { pair: year.slice(2), colors: AMBERS }].map(({ pair, colors }, row) => (
          <div key={row} className="grid min-h-0 flex-1 grid-cols-9 gap-[3px]" style={{ gridAutoRows: 'minmax(0, 1fr)' }}>
            {digitPair(pair).map((on, i) => <span key={i} className="rounded-[2px]" style={{ background: on ? colors[toneAt(i, colors.length)] : '#0B3766' }} />)}
          </div>
        ))}
      </div>
      <h1 className="story-rise story-rise-late m-0 mt-auto px-5 font-bold tracking-[-0.03em] [overflow-wrap:anywhere]" style={{ ...size(Math.min(42, 560 / longest)), lineHeight: 1.08 }}>
        {review.name}, {review.year}-yil sizniki bo'ldi
      </h1>
    </>
  );
}

function Thanks({ text }: { text: string }) {
  const px = text.length <= 110 ? 36 : text.length <= 220 ? 28 : text.length <= 350 ? 23 : 19;
  return (
    <div className="my-auto flex flex-col gap-[min(32px,4cqh)] px-6">
      <h1 className="story-rise m-0 font-bold tracking-[-0.02em] text-pretty whitespace-pre-line [overflow-wrap:anywhere]" style={{ ...size(px, 13), lineHeight: 1.26 }}>{text}</h1>
      <p className="story-rise story-rise-late m-0 font-medium" style={TEXT}>Direktordan sizga</p>
    </div>
  );
}

function Total({ review }: { review: YearReview }) {
  const total = review.total ?? 0;
  const calls = review.unit === 'CALL';
  const since = countedSince(review.since);
  const details = num(review.details ?? 0);
  return (
    <>
      <Head
        big={<Big>{formatCount(total)}</Big>}
        title={calls ? "ta qo'ng'iroq qildingiz" : 'ta furada ishladingiz'}
        text={(
          <>
            {calls ? `Har bir katak bitta qo'ng'iroq. ${details} ta lid bilan gaplashdingiz.` : `Har bir konteyner bitta fura. Ularda ${details} ta jarayonni yopdingiz.`}
            {since && <> Hisob <span className="whitespace-nowrap">{since}dan</span> boshlangan.</>}
          </>
        )}
      />
      <WallPicture count={total} colors={BLUES} label={`${formatCount(total)} ta ${calls ? 'katak' : 'konteyner'}`} />
    </>
  );
}

function BestMonth({ months, best, calls }: { months: number[]; best: NonNullable<YearReview['bestMonth']>; calls: boolean }) {
  const max = Math.max(...months);
  const cols = max <= 80 ? 2 : max <= 160 ? 3 : 4;
  const rows = Math.ceil(max / cols);
  const what = calls ? "ta qo'ng'iroq" : 'ta fura';
  return (
    <>
      <Head big={<Big letters>{monthName(best.month)}</Big>} title="eng zo'r oyingiz bo'ldi" text={`Bir oyda ${num(best.count)} ${what}`} />
      <Picture label={`Oylar bo'yicha: ${months.map((count, month) => `${monthName(month)} ${count}`).join(', ')}`} maxHeight={`${rows * 14 + 48}px`}>
        <div className={`grid h-full grid-cols-12 text-center leading-5 ${max > 99 ? 'gap-x-0.5 text-[11px]' : 'gap-x-1.5 text-[13px]'}`} style={{ gridTemplateRows: 'minmax(0, 1fr) 20px' }}>
          {months.map((count, month) => {
            const colors = month === best.month ? DEEPS : MIDS;
            const wall = buildWall(count, { width: cols * 12, maxHeight: Infinity, aspect: 0.9, minCols: cols, tones: colors.length });
            return (
              <div key={month} className={`flex h-full min-h-0 min-w-0 flex-col justify-end ${month === best.month ? 'font-bold' : ''}`}>
                {count > 0 && <span className="flex-none">{count}</span>}
                <svg viewBox={`0 0 ${wall.width} ${Math.max(1, wall.height)}`} preserveAspectRatio="none" className="block w-full flex-none" style={{ height: `calc((100% - 20px) * ${Math.ceil(count / cols) / rows})` }} aria-hidden="true">
                  {wall.paths.map((d, i) => <path key={colors[i]} d={d} fill={colors[i]} />)}
                </svg>
              </div>
            );
          })}
          {months.map((_, month) => <span key={month} className={month === best.month ? 'font-bold' : ''}>{monthName(month)[0]}</span>)}
        </div>
      </Picture>
    </>
  );
}

const Truck = () => (
  <svg viewBox="0 0 108 56" className="block h-full min-h-0 w-full min-w-0" aria-hidden="true">
    <rect y="4" width="72" height="36" rx="2" fill={AMBER} />
    <path d="M12 10v24M24 10v24M36 10v24M48 10v24M60 10v24" stroke="#C98F16" strokeWidth="2" />
    <path d="M76 14h15l15 14v12H76z" fill={WHITE} />
    <path d="M81 19h8l8 8H81z" fill="#3F86C9" />
    {[14, 32, 92].map((x) => <circle key={x} cx={x} cy="46" r="7.5" fill="#DCE9F7" />)}
    {[14, 32, 92].map((x) => <circle key={x} cx={x} cy="46" r="3" fill={NAVY} />)}
  </svg>
);

function BestDay({ best, calls }: { best: NonNullable<YearReview['bestDay']>; calls: boolean }) {
  const { count } = best;
  const cols = gridCols(count, 3, 1);
  const lanes = Array.from({ length: Math.ceil(count / cols) }, (_, lane) => Math.min(cols, count - lane * cols));
  return (
    <>
      <Head big={<Big letters color={AMBER}>{dayName(best.date)}</Big>} title="eng zo'r kuningiz" text={`Bir kunda ${num(count)} ${calls ? "ta qo'ng'iroq" : 'ta fura'}`} />
      {calls ? <WallPicture count={count} colors={AMBERS} label={`${count} ta katak`} minCols={6} /> : (
        <Picture label={`${count} ta fura`} className="px-0" maxHeight={`${lanes.length * (156 / cols + 16)}cqw`}>
          <div className="flex h-full flex-col">
            {lanes.map((trucks, lane) => (
              <div key={lane} className="grid min-h-0 flex-1 gap-3 border-0 border-t-[3px] border-dashed border-[#2F5C8C] px-5 py-[min(26px,2.4cqh)]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: 'minmax(0, 1fr)' }}>
                {Array.from({ length: trucks }, (_, i) => <Truck key={i} />)}
              </div>
            ))}
          </div>
        </Picture>
      )}
    </>
  );
}

/** Kunlar va mijozlar: bir xil kataklar panjarasi */
function Cells({ count, minCols, icon, label }: { count: number; minCols: number; icon: string; label: string }) {
  const cols = gridCols(count, minCols, 0.85);
  const rows = Math.ceil(count / cols);
  return (
    <Picture label={label} maxHeight={`${(rows / cols) * 104}cqw`}>
      <div className="grid h-full" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`, gap: cols > 10 ? 3 : 6 }}>
        {Array.from({ length: count }, (_, i) => (
          <span key={i} className="flex min-h-0 items-center justify-center rounded-[min(8px,2cqw)] text-[#FFFFFF]" style={{ background: DEEPS[toneAt(i, DEEPS.length)] }}>
            {cols <= 10 && <Icon icon={icon} className="h-[55%] max-h-7 w-[55%]" aria-hidden="true" />}
          </span>
        ))}
      </div>
    </Picture>
  );
}

const PAPER_MARKS = [[14, 18, 30], [14, 34, 52], [14, 50, 44], [14, 66, 52], [14, 82, 36]];

function Found({ count }: { count: number }) {
  const cols = gridCols(count, 4, 1.24);
  const rows = Math.ceil(count / cols);
  return (
    <>
      <Head big={<Big>{formatCount(count)}</Big>} title="ta xatoni siz topdingiz" text="Hamkasblaringizga yordam bergansiz" />
      <Picture label={`${count} ta hujjat, har birida topilgan xato belgilangan`} maxHeight={`${(rows / cols) * 128}cqw`}>
        <div className="grid h-full gap-[min(14px,3cqw)]" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>
          {Array.from({ length: count }, (_, i) => {
            const [x, y, width] = PAPER_MARKS[(i * 3 + 1) % PAPER_MARKS.length];
            return (
              <svg key={i} viewBox="0 0 76 102" className="block h-full min-h-0 w-full" aria-hidden="true">
                <rect width="76" height="102" rx="6" fill={WHITE} />
                <path d={PAPER_MARKS.map(([left, top, length]) => `M${left} ${top}h${length - 4}`).join('')} stroke="#B8CFE6" strokeWidth="5" strokeLinecap="round" />
                <rect x={x - 7} y={y - 8.5} width={width + 10} height="17" rx="8.5" fill={AMBER} />
                <path d={`M${x} ${y}h${width - 4}`} stroke={NAVY} strokeWidth="5" strokeLinecap="round" />
              </svg>
            );
          })}
        </div>
      </Picture>
    </>
  );
}

function Medal({ medal: { type, count, period }, large = false }: { medal: YearReview['medals'][number]; large?: boolean }) {
  const { name, image } = MEDAL_DETAILS[type];
  return (
    <li className="flex min-h-0 min-w-0 flex-col items-center text-center">
      <img src={image} alt="" className="min-h-0 w-full flex-1 object-contain" />
      <span className="flex-none leading-tight font-bold" style={size(large ? 20 : 16, 13)}>{name}</span>
      <span className="flex-none leading-snug" style={size(16, 13)}>{count > 1 ? `${count} marta` : medalPeriod(period)}</span>
    </li>
  );
}

function Medals({ review }: { review: YearReview }) {
  const { medals } = review;
  // Uchtagacha bo'lsa eng qimmati katta turadi, ko'p bo'lsa hammasi bir xil
  const [featured, rest] = medals.length <= 3 ? [medals.slice(0, 1), medals.slice(1)] : [[], medals];
  const cols = medals.length <= 3 ? 2 : 3;
  return (
    <>
      <h1 className="story-rise m-0 flex-none px-5 font-bold tracking-[-0.03em]" style={{ ...size(46, 26), lineHeight: 1.06 }}>{medalCount(review)} ta medal oldingiz</h1>
      <div className="story-rise story-rise-late flex min-h-0 flex-1 flex-col gap-[min(18px,2cqh)] px-5">
        {featured.length > 0 && <ul className="m-0 grid min-h-0 list-none p-0" style={{ flex: '1.55 1 0', gridTemplateRows: 'minmax(0, 1fr)' }}>{featured.map((medal) => <Medal key={medal.type} medal={medal} large />)}</ul>}
        {rest.length > 0 && (
          <ul className="m-0 grid min-h-0 list-none gap-3 p-0" style={{ flex: '1 1 0', gridTemplateColumns: `repeat(${Math.min(cols, rest.length)}, minmax(0, 1fr))`, gridAutoRows: 'minmax(0, 1fr)' }}>
            {rest.map((medal) => <Medal key={medal.type} medal={medal} />)}
          </ul>
        )}
      </div>
    </>
  );
}

/** Kirish va maqsaddan boshqa istoriyalar shu yerda; tugmalari borlarini sahifa o'zi qo'shadi */
export function StorySlide({ slide, review }: { slide: Exclude<Slide, 'goal'>; review: YearReview }) {
  const calls = review.unit === 'CALL';
  switch (slide) {
    case 'intro': return <Intro review={review} />;
    case 'thanks': return <Thanks text={review.thanks ?? ''} />;
    case 'total': return <Total review={review} />;
    case 'bestMonth': return review.bestMonth && review.months && <BestMonth months={review.months} best={review.bestMonth} calls={calls} />;
    case 'bestDay': return review.bestDay && <BestDay best={review.bestDay} calls={calls} />;
    case 'flawless': return (
      <>
        <Head big={<Big color={BLUE}>{String(review.flawlessDays)}</Big>} title="kun ketma-ket birorta ham xatosiz" />
        <Cells count={review.flawlessDays ?? 0} minCols={7} icon="solar:check-circle-bold-duotone" label={`${review.flawlessDays} ta xatosiz kun`} />
      </>
    );
    case 'found': return <Found count={review.foundErrors ?? 0} />;
    case 'won': return (
      <>
        <Head big={<Big color={BLUE}>{String(review.wonClients)}</Big>} title="ta yangi mijoz olib keldingiz" />
        <Cells count={review.wonClients ?? 0} minCols={4} icon="solar:user-bold-duotone" label={`${review.wonClients} ta yangi mijoz`} />
      </>
    );
    case 'medals': return <Medals review={review} />;
    case 'team': return (
      <>
        <Head big={<Big>{formatCount(review.team)}</Big>} title="ta furani birgalikda rasmiylashtirdik" text={`Butun jamoamizning ${review.year}-yili`} />
        <WallPicture count={review.team} colors={['#5FA3E0']} label={`${formatCount(review.team)} ta kichik konteyner`} aspect={2.4} minCols={12} className="px-0" />
      </>
    );
  }
}
