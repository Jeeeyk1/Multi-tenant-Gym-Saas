'use client';

import { useState } from 'react';
import { Button, TextAreaField, TextField } from '@gym-saas/ui';
import { updateGymProfile } from '@/lib/actions/settings';
import {
  EMAIL_MAX_LENGTH,
  GYM_DESCRIPTION_MAX_LENGTH,
  PHONE_HINT,
  PHONE_MAX_LENGTH,
  PROFILE_URL_MAX_LENGTH,
  isPhone,
  isWebUrl,
} from '@/lib/form-validation';
import { useToast } from '@/components/ui/toast-provider';
import type { GymProfile } from '@/types/api';
import { SectionError, SettingsSection } from './settings-section';

type FieldErrors = Partial<Record<'contactPhone' | 'facebookUrl' | 'instagramUrl', string>>;

/** An empty field is sent as null, which clears what was saved. */
const valueOrNull = (value: string) => value.trim() || null;

function fieldErrors(phone: string, facebookUrl: string, instagramUrl: string): FieldErrors {
  const errors: FieldErrors = {};
  if (phone.trim() && !isPhone(phone.trim())) errors.contactPhone = `Check the phone number. ${PHONE_HINT}.`;
  if (facebookUrl.trim() && !isWebUrl(facebookUrl.trim())) errors.facebookUrl = 'Enter the full link, starting with https://';
  if (instagramUrl.trim() && !isWebUrl(instagramUrl.trim())) errors.instagramUrl = 'Enter the full link, starting with https://';
  return errors;
}

/** Contact details, description and social links, shown to members in the app. */
export function ProfileForm({ profile }: { profile: GymProfile | null }) {
  const toast = useToast();
  const [contactEmail, setContactEmail] = useState(profile?.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(profile?.contactPhone ?? '');
  const [description, setDescription] = useState(profile?.description ?? '');
  const [facebookUrl, setFacebookUrl] = useState(profile?.facebookUrl ?? '');
  const [instagramUrl, setInstagramUrl] = useState(profile?.instagramUrl ?? '');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setError(null);
    const invalid = fieldErrors(contactPhone, facebookUrl, instagramUrl);
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) {
      setError('Fix the fields marked above.');
      return;
    }
    setSaving(true);
    try {
      const result = await updateGymProfile({
        contactEmail: valueOrNull(contactEmail),
        contactPhone: valueOrNull(contactPhone),
        description: valueOrNull(description),
        facebookUrl: valueOrNull(facebookUrl),
        instagramUrl: valueOrNull(instagramUrl),
      });
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
        return;
      }
      toast.success('Profile saved.');
    } catch {
      const message = 'Could not save the profile. Check your connection and try again.';
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsSection
      id="profile"
      title="Profile"
      description="How members reach you. Shown on your gym's page in the app. Leave a field empty to remove it."
      footer={
        <>
          <SectionError message={error} />
          <Button onClick={handleSave} disabled={saving}>
            {saving ? 'Saving…' : 'Save profile'}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <TextField
          label="Email"
          type="email"
          value={contactEmail}
          maxLength={EMAIL_MAX_LENGTH}
          onChange={(e) => setContactEmail(e.target.value)}
          placeholder="e.g. hello@yourgym.com"
          disabled={saving}
        />
        <TextField
          label="Phone"
          type="tel"
          value={contactPhone}
          maxLength={PHONE_MAX_LENGTH}
          onChange={(e) => setContactPhone(e.target.value)}
          placeholder="e.g. +63 912 345 6789"
          error={errors.contactPhone}
          disabled={saving}
        />
      </div>
      <TextAreaField
        label="Description"
        value={description}
        maxLength={GYM_DESCRIPTION_MAX_LENGTH}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="e.g. A friendly neighbourhood gym, open 6 AM to 10 PM"
        rows={3}
        disabled={saving}
      />
      <TextField
        label="Facebook link"
        type="url"
        value={facebookUrl}
        maxLength={PROFILE_URL_MAX_LENGTH}
        onChange={(e) => setFacebookUrl(e.target.value)}
        placeholder="e.g. https://facebook.com/yourgym"
        error={errors.facebookUrl}
        disabled={saving}
      />
      <TextField
        label="Instagram link"
        type="url"
        value={instagramUrl}
        maxLength={PROFILE_URL_MAX_LENGTH}
        onChange={(e) => setInstagramUrl(e.target.value)}
        placeholder="e.g. https://instagram.com/yourgym"
        error={errors.instagramUrl}
        disabled={saving}
      />
    </SettingsSection>
  );
}
