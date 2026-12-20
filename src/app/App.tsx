/** Shell of the app: picks the page for the address and keeps the global hosts alive. */
import type { ComponentChildren } from 'preact';
import { lazy, Suspense } from 'preact/compat';
import { useEffect, useErrorBoundary, useState } from 'preact/hooks';
import { profile } from '../data/store';
import { errors } from '../i18n/de';
import { Button, Empty } from '../ui/components/base';
import { ConfirmHost, ToastHost } from '../ui/components/overlay';
import { CelebrationHost } from '../ui/fx/Celebration';
import { Splash } from '../ui/fx/Splash';
import { HomePage } from '../ui/pages/Home';
import { TrainingPage } from '../ui/pages/Training';
import { CardioPage } from '../ui/pages/Cardio';
import { FoodPage } from '../ui/pages/Food';
import { OnboardingPage } from '../ui/pages/Onboarding';
import { FULLSCREEN, direction, href, navigate, route } from './router';
import { online, secondTab } from './state';
import { takeOver } from './effects';
import { Failure } from './Failure';
import { routeParked } from '../features';
import { TabBar } from './TabBar';
import { UpdatePrompt } from './UpdatePrompt';

const WegPage = lazy(() => import('../ui/pages/Weg').then((m) => m.WegPage));
const DuPage = lazy(() => import('../ui/pages/Du').then((m) => m.DuPage));
const ProgressPage = lazy(() => import('../ui/pages/Progress').then((m) => m.ProgressPage));
const ExercisesPage = lazy(() => import('../ui/pages/Exercises').then((m) => m.ExercisesPage));
const PlayerPage = lazy(() => import('../ui/pages/Player').then((m) => m.PlayerPage));
const CounterPage = lazy(() => import('../ui/pages/Counter').then((m) => m.CounterPage));
const RunPage = lazy(() => import('../ui/pages/Run').then((m) => m.RunPage));
const TimerPage = lazy(() => import('../ui/pages/Timer').then((m) => m.TimerPage));
const ScannerPage = lazy(() => import('../ui/pages/Scanner').then((m) => m.ScannerPage));
const PlanPage = lazy(() => import('../ui/pages/Plan').then((m) => m.PlanPage));
const SettingsPage = lazy(() => import('../ui/pages/Settings').then((m) => m.SettingsPage));
const VersionsPage = lazy(() => import('../ui/pages/Versions').then((m) => m.VersionsPage));
const RulesPage = lazy(() => import('../ui/pages/Info').then((m) => m.RulesPage));
const InfoPage = lazy(() => import('../ui/pages/Info').then((m) => m.InfoPage));
const PrivacyPage = lazy(() => import('../ui/pages/Info').then((m) => m.PrivacyPage));
const DesignPage = lazy(() => import('../ui/pages/Design').then((m) => m.DesignPage));
const ShopPage = lazy(() => import('../ui/pages/Shop').then((m) => m.ShopPage));
const ArenaPage = lazy(() => import('../ui/arena/ArenaPage').then((m) => m.ArenaPage));
const FightPage = lazy(() => import('../ui/arena/fight/FightPage').then((m) => m.FightPage));
const PracticePage = lazy(() => import('../ui/practice/PracticePage').then((m) => m.PracticePage));
const AlarmPage = lazy(() => import('../ui/alarm/AlarmPage').then((m) => m.AlarmPage));
const MusclePage = lazy(() => import('../ui/muscles/MusclePage').then((m) => m.MusclePage));

/** Old address of the loot chests, which live in the Schmiede now. */
function ToForge() {
  useEffect(() => navigate('schmiede', undefined, { replace: true }), []);
  return <div class="spinner" />;
}

/** Where the route of a parked feature leads (see features.ts). */
function ToHome() {
  useEffect(() => navigate('heute', undefined, { replace: true }), []);
  return <div class="spinner" />;
}

const PAGES: Record<string, () => ComponentChildren> = {
  du: () => <DuPage />,
  weg: () => <WegPage />,
  heute: () => <HomePage />,
  training: () => <TrainingPage />,
  ausdauer: () => <CardioPage />,
  essen: () => <FoodPage />,
  fortschritt: () => <ProgressPage />,
  uebungen: () => <ExercisesPage />,
  player: () => <PlayerPage />,
  zaehler: () => <CounterPage />,
  lauf: () => <RunPage />,
  timer: () => <TimerPage />,
  scanner: () => <ScannerPage />,
  plan: () => <PlanPage />,
  einstellungen: () => <SettingsPage />,
  spielregeln: () => <RulesPage />,
  versionen: () => <VersionsPage />,
  infos: () => <InfoPage />,
  datenschutz: () => <PrivacyPage />,
  design: () => <DesignPage />,
  schmiede: () => <ShopPage />,
  arena: () => <ArenaPage />,
  kampf: () => <FightPage />,
  ueben: () => <PracticePage />,
  wecker: () => <AlarmPage />,
  drache: () => <ToForge />,
  muskeln: () => <MusclePage />,
};

/** Pages that work before the first setup is finished. */
const OPEN = new Set(['einstellungen', 'infos', 'datenschutz', 'spielregeln']);

function NotFound() {
  return (
    <main class="page">
      <Empty icon="map" title={errors.page} action={<Button href={href('heute')}>{errors.goHome}</Button>} />
    </main>
  );
}

function Screen() {
  const [error] = useErrorBoundary();
  if (error) return <Failure error={error} />;
  const { path } = route.value;
  if (!profile.value.onboardedAt && !OPEN.has(path)) return <OnboardingPage />;
  if (routeParked(path)) return <ToHome />;
  const page = PAGES[path];
  return <Suspense fallback={<div class="spinner" />}>{page ? page() : <NotFound />}</Suspense>;
}

/** The page container. The slide belongs to the moment the page appears: a later address change must not replay it. */
function ScreenFrame() {
  const [slide] = useState(() => direction.peek());
  return (
    <div class={slide === 'none' ? 'screen' : `screen slide-${slide}`}>
      <Screen />
    </div>
  );
}

export function App() {
  const { path, params } = route.value;
  const onboarding = !profile.value.onboardedAt && !OPEN.has(path);
  const fullscreen = FULLSCREEN.has(path) || onboarding;

  // iOS Safari only shows pressed styles (:active) when the page listens for touches at all.
  useEffect(() => {
    const listen = () => undefined;
    document.addEventListener('touchstart', listen, { passive: true });
    return () => document.removeEventListener('touchstart', listen);
  }, []);

  if (secondTab.value) {
    return (
      <main class="page center">
        <p>{errors.secondTab}</p>
        <Button variant="primary" onClick={takeOver}>
          {errors.useHere}
        </Button>
      </main>
    );
  }

  return (
    <>
      <div class={fullscreen ? 'shell full' : 'shell'}>
        {!online.value && !fullscreen && <div class="offline-pill">{errors.offline}</div>}
        {/* The key restarts the entrance animation on every page change. */}
        <ScreenFrame key={`${path}?${params.get('id') ?? ''}`} />
      </div>
      {!fullscreen && <TabBar />}
      <CelebrationHost />
      <ConfirmHost />
      <ToastHost />
      <UpdatePrompt />
      <Splash />
    </>
  );
}
