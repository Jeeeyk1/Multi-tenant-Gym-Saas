import type { Metadata } from 'next';
import { getSessionUser } from '@/lib/auth';
import { redirectWithoutAccess } from '@/lib/access';
import { getGymDetail } from '@/lib/actions/settings';
import { BrandingForm } from '@/components/settings/branding-form';
import { ProfileForm } from '@/components/settings/profile-form';
import { SETTINGS_SECTIONS } from '@/components/settings/settings-section';
import { SchedulesForm } from '@/components/settings/schedules-form';
import { TeamPermissions } from '@/components/settings/team-permissions';
import { getOr } from '@/lib/api';
import type { RoleSetting } from '@/lib/actions/role-settings';
import { PageContainer, PageHeader, buttonClasses } from '@gym-saas/ui';

export const metadata: Metadata = { title: 'Settings' };

export default async function SettingsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  if (!user.permissions.includes('gym.settings')) redirectWithoutAccess('/dashboard/settings');

  const [gymDetail, roleSettings] = await Promise.all([
    getGymDetail(),
    getOr<RoleSetting[], null>(`/gyms/${user.gymId}/role-settings`, null),
  ]);

  return (
    <PageContainer width="form">
      <PageHeader title="Settings" description="Your gym's profile, branding, opening hours and what your team can do." />
      {/* Plain links, so unsaved edits in one section stay while jumping to another. */}
      <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
        {SETTINGS_SECTIONS.map((section) => (
          <a key={section.id} href={`#${section.id}`} className={buttonClasses('secondary', 'sm')}>
            {section.label}
          </a>
        ))}
      </nav>
      <div className="space-y-6">
        <ProfileForm profile={gymDetail.profile} />
        <BrandingForm gymDetail={gymDetail} />
        <SchedulesForm schedules={gymDetail.schedules ?? []} />
        <TeamPermissions settings={roleSettings} />
      </div>
    </PageContainer>
  );
}
