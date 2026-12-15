'use client';

import useStorage from '../../hooks/use-storage';
import { ACCESS_TOKEN } from '../../keys';
import { ROW_LABEL, ToggleRow } from './game-kit';
import { useAppSettings } from '../../providers/app-provider';
import TextButton from '@repo/ui/text-button';
import {
  SheetBody,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@repo/ui/sheet';

const SettingsSheet = () => {
  const { settings, updateSettings } = useAppSettings();
  const [, , removeAccessToken] = useStorage<string | null>(ACCESS_TOKEN, null);

  const signOut = () => {
    removeAccessToken();
  };

  return (
    <>
      <SheetHeader>
        <SheetTitle>Settings</SheetTitle>
        <SheetDescription>Sound, music and session.</SheetDescription>
      </SheetHeader>

      <SheetBody className="flex flex-col gap-4">
        <ToggleRow
          label="Sound FX"
          value={settings.sound}
          onChange={(sound) => updateSettings({ sound })}
        />
        <ToggleRow
          label="Music"
          value={settings.music}
          onChange={(music) => updateSettings({ music })}
        />

        <div className="flex flex-col gap-2 rounded-xl border-2 border-[#6b2f00] bg-black/25 px-4 py-3 shadow-[inset_0_2px_0_rgba(255,255,255,0.08)]">
          <span className={ROW_LABEL}>
            Volume — {Math.round(settings.volume * 100)}%
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={Math.round(settings.volume * 100)}
            onChange={(e) =>
              updateSettings({ volume: Number(e.target.value) / 100 })
            }
            aria-label="Volume"
            className="volume-slider h-3 w-full cursor-pointer appearance-none rounded-xl border-2 border-[#6b2f00] bg-[#3a3a3a] accent-[#ffd61f]"
          />
        </div>
      </SheetBody>

      <SheetFooter>
        <TextButton onClick={signOut} className="w-full text-lg">
          Sign Out
        </TextButton>
      </SheetFooter>
    </>
  );
};

export default SettingsSheet;
