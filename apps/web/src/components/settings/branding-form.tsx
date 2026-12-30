'use client';

import { useRef, useState, useEffect } from 'react';
import { flashOutline } from 'ionicons/icons';
import { Button, Icon } from '@gym-saas/ui';
import { cn } from '@/lib/utils';
import { updateGymProfile, uploadGymLogo } from '@/lib/actions/settings';
import { useToast } from '@/components/ui/toast-provider';
import type { GymDetail } from '@/types/api';
import { onAccent } from '@/lib/accent';
import { LOGO_MAX_BYTES, fileTooLargeMessage } from '@/lib/upload-limits';
import { SectionError, SettingsSection } from './settings-section';

const THEME_PRESETS = [
  { id: 'mint',    name: 'Mint',    primary: '#6EE7B7', secondary: '#3B82F6' },
  { id: 'ocean',   name: 'Ocean',   primary: '#38BDF8', secondary: '#6366F1' },
  { id: 'fire',    name: 'Fire',    primary: '#FB923C', secondary: '#EF4444' },
  { id: 'violet',  name: 'Violet',  primary: '#A78BFA', secondary: '#EC4899' },
  { id: 'gold',    name: 'Gold',    primary: '#FBBF24', secondary: '#F97316' },
  { id: 'rose',    name: 'Rose',    primary: '#FB7185', secondary: '#E11D48' },
  { id: 'emerald', name: 'Emerald', primary: '#34D399', secondary: '#059669' },
  { id: 'neon',    name: 'Neon',    primary: '#4ADE80', secondary: '#22D3EE' },
] as const;

type PresetId = typeof THEME_PRESETS[number]['id'] | 'custom';

function activePreset(primary: string, secondary: string): PresetId {
  const match = THEME_PRESETS.find(
    (p) => p.primary.toUpperCase() === primary.toUpperCase() && p.secondary.toUpperCase() === secondary.toUpperCase(),
  );
  return match ? match.id : 'custom';
}


interface Props {
  gymDetail: GymDetail;
}

const HEX_INPUT =
  'h-control w-full rounded-md border border-border bg-surface px-3 font-mono text-sm uppercase tracking-widest text-foreground ' +
  'focus:border-transparent focus:outline-none focus:ring-2 focus:ring-focus-ring';

/** Logo and colour theme. */
/** Only a local preview (blob:) or an http(s) link is ever used as the image source. */
function safeImageSrc(src: string | null): string | null {
  if (!src) return null;
  try {
    const { protocol } = new URL(src);
    return protocol === 'blob:' || protocol === 'https:' || protocol === 'http:' ? src : null;
  } catch {
    return null;
  }
}

export function BrandingForm({ gymDetail }: Props) {
  const toast = useToast();
  const profile = gymDetail.profile;

  const [primaryColor, setPrimaryColor] = useState(profile?.primaryColor ?? '#6EE7B7');
  const [secondaryColor, setSecondaryColor] = useState(profile?.secondaryColor ?? '#3B82F6');
  const [primaryHex, setPrimaryHex] = useState(profile?.primaryColor ?? '#6EE7B7');
  const [secondaryHex, setSecondaryHex] = useState(profile?.secondaryColor ?? '#3B82F6');
  const [selected, setSelected] = useState<PresetId>(() =>
    activePreset(profile?.primaryColor ?? '#6EE7B7', profile?.secondaryColor ?? '#3B82F6'),
  );

  const [logoUrl, setLogoUrl] = useState<string | null>(profile?.logoUrl ?? null);
  /** The logo as last saved, so an unchanged logo isn't sent and a removed one is sent as null. */
  const [savedLogoUrl, setSavedLogoUrl] = useState<string | null>(profile?.logoUrl ?? null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);

  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);

  // Keep hex inputs in sync when colors change programmatically
  useEffect(() => { setPrimaryHex(primaryColor); }, [primaryColor]);
  useEffect(() => { setSecondaryHex(secondaryColor); }, [secondaryColor]);

  const selectPreset = (id: PresetId) => {
    setSelected(id);
    if (id !== 'custom') {
      const preset = THEME_PRESETS.find((p) => p.id === id)!;
      setPrimaryColor(preset.primary);
      setSecondaryColor(preset.secondary);
    }
  };

  const handlePrimaryHex = (val: string) => {
    const clean = val.startsWith('#') ? val : `#${val}`;
    setPrimaryHex(clean);
    if (/^#[0-9A-Fa-f]{6}$/.test(clean)) {
      setPrimaryColor(clean.toUpperCase());
      setSelected('custom');
    }
  };

  const handleSecondaryHex = (val: string) => {
    const clean = val.startsWith('#') ? val : `#${val}`;
    setSecondaryHex(clean);
    if (/^#[0-9A-Fa-f]{6}$/.test(clean)) {
      setSecondaryColor(clean.toUpperCase());
      setSelected('custom');
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file
    if (!file) return;
    if (file.size > LOGO_MAX_BYTES) {
      const message = fileTooLargeMessage(file.size, LOGO_MAX_BYTES);
      setError(message);
      toast.error(message);
      return;
    }
    setError(null);
    setPendingFile(file);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleSave = async () => {
    setError(null);
    const fail = (message: string) => {
      setError(message);
      toast.error(message);
    };
    setSaving(true);
    try {
      let finalLogoUrl = logoUrl;
      if (pendingFile) {
        setUploadingLogo(true);
        const form = new FormData();
        form.append('file', pendingFile);
        const upload = await uploadGymLogo(form);
        setUploadingLogo(false);
        if (!upload.url) {
          fail(upload.error ?? 'Logo upload failed.');
          return;
        }
        finalLogoUrl = upload.url;
        setLogoUrl(finalLogoUrl);
        setLogoPreview(null);
        setPendingFile(null);
      }
      const result = await updateGymProfile({
        primaryColor,
        secondaryColor,
        ...(finalLogoUrl !== savedLogoUrl ? { logoUrl: finalLogoUrl } : {}),
      });
      if (result.error) {
        fail(result.error);
        return;
      }
      setSavedLogoUrl(finalLogoUrl);
      toast.success('Branding saved.');
    } catch {
      fail('Could not save branding. Check your connection and try again.');
    } finally {
      setSaving(false);
      setUploadingLogo(false);
    }
  };

  const currentLogo = safeImageSrc(logoPreview ?? logoUrl);

  return (
    <SettingsSection
      id="branding"
      title="Branding"
      description="Your logo and colours in the member app."
      footer={
        <>
          <SectionError message={error} />
          <Button onClick={handleSave} disabled={saving}>
            {uploadingLogo ? 'Uploading logo…' : saving ? 'Saving…' : 'Save branding'}
          </Button>
        </>
      }
    >
      {/* Logo */}
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground font-medium">Gym logo</p>
        <div className="flex items-center gap-4">
          <div className={cn('w-16 h-16 rounded-xl border border-border flex items-center justify-center overflow-hidden flex-shrink-0', currentLogo ? 'bg-logo-surface' : 'bg-background')}>
            {currentLogo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentLogo} alt="Gym logo" className="w-full h-full object-cover" />
            ) : (
              <span className="text-xl font-bold text-muted-foreground">
                {gymDetail.name.charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="space-y-1">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="text-sm text-primary hover:underline font-medium"
            >
              {currentLogo ? 'Change logo' : 'Upload logo'}
            </button>
            {currentLogo && (
              <button
                type="button"
                onClick={() => { setLogoUrl(null); setLogoPreview(null); setPendingFile(null); }}
                className="block text-xs text-muted-foreground hover:text-destructive-text transition"
              >
                Remove
              </button>
            )}
            <p className="text-xs text-muted-foreground">JPG, PNG or SVG. Max 5 MB.</p>
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/svg+xml,image/webp"
          className="hidden"
          onChange={handleFileSelect}
        />
        {pendingFile && (
          <p className="text-xs text-warning">New logo ready — will upload when you save.</p>
        )}
      </div>

      {/* Theme colour */}
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground font-medium">Colour theme</p>

        {/* Preset gradient cards */}
        <div className="grid grid-cols-4 gap-2">
          {THEME_PRESETS.map((preset) => {
            const isActive = selected === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset.id)}
                aria-pressed={isActive}
                className={cn(
                  'rounded-lg overflow-hidden border-2 transition-all text-left',
                  isActive ? 'border-foreground scale-[1.03]' : 'border-transparent hover:border-border',
                )}
              >
                <div
                  className="h-6 w-full"
                  style={{ background: `linear-gradient(to right, ${preset.primary}, ${preset.secondary})` }}
                />
                <div className={cn(
                  'px-2 py-1 text-xs font-medium',
                  isActive ? 'text-foreground bg-background' : 'text-muted-foreground bg-card',
                )}>
                  {preset.name}
                </div>
              </button>
            );
          })}

          {/* Custom card */}
          <button
            type="button"
            onClick={() => selectPreset('custom')}
            aria-pressed={selected === 'custom'}
            className={cn(
              'rounded-lg overflow-hidden border-2 transition-all text-left',
              selected === 'custom' ? 'border-foreground scale-[1.03]' : 'border-transparent hover:border-border',
            )}
          >
            <div
              className="h-6 w-full"
              style={{ background: `linear-gradient(to right, ${primaryColor}, ${secondaryColor})` }}
            />
            <div className={cn(
              'px-2 py-1 text-xs font-medium',
              selected === 'custom' ? 'text-foreground bg-background' : 'text-muted-foreground bg-card',
            )}>
              Custom
            </div>
          </button>
        </div>

        {/* Custom pickers — only shown when Custom is selected */}
        {selected === 'custom' && (
          <div className="grid grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <label htmlFor="primary-hex" className="text-label text-foreground">
                Primary
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Primary colour"
                  value={primaryColor}
                  onChange={(e) => { setPrimaryColor(e.target.value.toUpperCase()); setSelected('custom'); }}
                  className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent p-0.5 flex-shrink-0"
                />
                <input
                  id="primary-hex"
                  type="text"
                  value={primaryHex}
                  onChange={(e) => handlePrimaryHex(e.target.value)}
                  placeholder="#6EE7B7"
                  maxLength={7}
                  className={HEX_INPUT}
                />
              </div>
            </div>
            <div className="space-y-2">
              <label htmlFor="secondary-hex" className="text-label text-foreground">
                Secondary
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Secondary colour"
                  value={secondaryColor}
                  onChange={(e) => { setSecondaryColor(e.target.value.toUpperCase()); setSelected('custom'); }}
                  className="w-9 h-9 rounded-lg border border-border cursor-pointer bg-transparent p-0.5 flex-shrink-0"
                />
                <input
                  id="secondary-hex"
                  type="text"
                  value={secondaryHex}
                  onChange={(e) => handleSecondaryHex(e.target.value)}
                  placeholder="#3B82F6"
                  maxLength={7}
                  className={HEX_INPUT}
                />
              </div>
            </div>
          </div>
        )}

        {/* Live preview */}
        <div>
          <p className="text-xs text-muted-foreground mb-2">Preview</p>
          <div
            className="rounded-lg px-6 py-3 inline-flex items-center gap-2 text-sm font-semibold"
            style={{ background: `linear-gradient(to right, ${primaryColor}, ${secondaryColor})`, color: onAccent(primaryColor) }}
          >
            <span>Check in</span>
            <Icon icon={flashOutline} size={16} />
          </div>
        </div>
      </div>
    </SettingsSection>
  );
}
