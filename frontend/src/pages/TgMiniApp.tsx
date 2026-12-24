import { useState } from 'react';
import TgCargo from './TgCargo';
import TgDebitor from './TgDebitor';
import { readStartParam } from './tgShell';

// Botning bitta Mini App manzili bor (/tg/cargo); qaysi sahifa ochilishi guruhdagi tugma havolasidan aniqlanadi.
export default function TgMiniApp() {
  const [isDebitor] = useState(() => readStartParam().endsWith('_debitor'));
  return isDebitor ? <TgDebitor /> : <TgCargo />;
}
