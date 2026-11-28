import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from './game/config';
import { FeriaGameEngine } from './game/engine';
import type { CharacterId, DifficultyId, GameSettings, HudSnapshot, ProduceId, WorkerTypeId } from './game/types';
import { GameHUD } from './components/GameHUD';
import { PauseGameOverModal } from './components/PauseGameOverModal';
import { SettingsModal } from './components/SettingsModal';
import { TitleScreen } from './components/TitleScreen';
import { UpgradesModal } from './components/UpgradesModal';

function loadSettings(): GameSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<FeriaGameEngine | null>(null);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [selectedDifficulty, setSelectedDifficulty] = useState<DifficultyId>('normal');
  const [selectedCharacter, setSelectedCharacter] = useState<CharacterId>('lili');
  const [savedSummary, setSavedSummary] = useState<{
    difficulty: DifficultyId;
    level: number;
    money: number;
    character: CharacterId;
  } | null>(null);
  const [upgradesOpen, setUpgradesOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Sync game state to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = hud?.phase || 'title';
  }, [hud?.phase]);

  // Mount Three.js engine once in isolated sibling ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const initialSettings = loadSettings();
    const engine = new FeriaGameEngine(mount, initialSettings, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;

    const summary = engine.getSavedSummary();
    setSavedSummary(summary);
    if (summary) {
      setSelectedDifficulty(summary.difficulty);
      setSelectedCharacter(summary.character);
    }

    // Support ?autostart=1 for instant gameplay boot
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      if (summary) {
        engine.continueGame();
      } else {
        engine.startNewGame('normal', 'lili');
      }
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, Pause Esc/P, Mute M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine || !hud) return;

      if (hud.phase === 'title' && !settingsOpen) {
        if (e.code === 'Enter' || e.code === 'Space') {
          const activeTag = document.activeElement?.tagName;
          if (activeTag !== 'BUTTON' && activeTag !== 'INPUT') {
            e.preventDefault();
            if (savedSummary) {
              engine.continueGame();
            } else {
              engine.startNewGame(selectedDifficulty, selectedCharacter);
            }
          }
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        if (settingsOpen) {
          setSettingsOpen(false);
        } else if (upgradesOpen) {
          setUpgradesOpen(false);
        } else if (hud.phase === 'playing') {
          engine.setPhase('paused');
        } else if (hud.phase === 'paused') {
          engine.setPhase('playing');
        }
      } else if (e.code === 'KeyM' && hud.phase === 'playing') {
        setSettings((prev) => {
          const next = { ...prev, soundEnabled: !prev.soundEnabled };
          engine.updateSettings(next);
          window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
          return next;
        });
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud, savedSummary, selectedCharacter, selectedDifficulty, settingsOpen, upgradesOpen]);

  const handleSettingsChange = useCallback((next: GameSettings) => {
    setSettings(next);
    engineRef.current?.updateSettings(next);
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      engineRef.current?.updateSettings(next);
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const handleStartNewGame = useCallback(() => {
    setUpgradesOpen(false);
    setSettingsOpen(false);
    engineRef.current?.startNewGame(selectedDifficulty, selectedCharacter);
    setSavedSummary(engineRef.current?.getSavedSummary() || null);
  }, [selectedCharacter, selectedDifficulty]);

  const handleContinueGame = useCallback(() => {
    setUpgradesOpen(false);
    setSettingsOpen(false);
    engineRef.current?.continueGame();
  }, []);

  const handleReturnToTitle = useCallback(() => {
    setUpgradesOpen(false);
    setSettingsOpen(false);
    engineRef.current?.setPhase('title');
    setSavedSummary(engineRef.current?.getSavedSummary() || null);
  }, []);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#9BD4F0]">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        data-testid="feria-canvas"
        className="absolute inset-0 w-full h-full"
      />

      {/* Title Screen */}
      {(!hud || hud.phase === 'title') && (
        <TitleScreen
          savedSummary={savedSummary}
          selectedDifficulty={selectedDifficulty}
          selectedCharacter={selectedCharacter}
          onSelectDifficulty={setSelectedDifficulty}
          onSelectCharacter={setSelectedCharacter}
          onStartNewGame={handleStartNewGame}
          onContinueGame={handleContinueGame}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* Active Gameplay HUD */}
      {hud && hud.phase === 'playing' && (
        <GameHUD
          hud={hud}
          settings={settings}
          onJoystickMove={(x, y) => engineRef.current?.setJoystickVector(x, y)}
          onSprintChange={(s) => engineRef.current?.setSprintHeld(s)}
          onPrimaryAction={() => engineRef.current?.triggerPrimaryAction()}
          onClearCarrying={() => engineRef.current?.clearCarryingStack()}
          onCycleCamera={() => engineRef.current?.cycleCameraZoom()}
          onOpenUpgrades={() => setUpgradesOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.setPhase('paused')}
        />
      )}

      {/* Upgrades & Management Modal */}
      {hud && hud.phase === 'playing' && upgradesOpen && (
        <UpgradesModal
          hud={hud}
          onClose={() => setUpgradesOpen(false)}
          onBuyStock={(id: ProduceId, qty: number) => engineRef.current?.buyWholesaleStock(id, qty)}
          onUnlockProduce={(id: ProduceId) => engineRef.current?.unlockProduce(id)}
          onBuyUpgrade={(kind) => engineRef.current?.buyUpgrade(kind)}
          onHireOrUpgradeWorker={(id: WorkerTypeId) => engineRef.current?.hireOrUpgradeWorker(id)}
        />
      )}

      {/* Pause & Game Over Modals */}
      {hud && (hud.phase === 'paused' || hud.phase === 'gameover') && (
        <PauseGameOverModal
          mode={hud.phase}
          hud={hud}
          onResume={() => engineRef.current?.setPhase('playing')}
          onRestart={handleStartNewGame}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnToTitle={handleReturnToTitle}
        />
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}
    </main>
  );
}
