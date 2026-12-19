import { createFileRoute } from '@tanstack/react-router';
import { SettingsPage } from '@/components/citypulse/settings-page';
export const Route = createFileRoute('/settings')({
 head: () => ({ meta: [{title: 'Workspace settings | CityPulse AI'}, {name: 'description', content: 'Manage your Sahiwal profile, account security, notifications and workspace settings.'}, {property: 'og:title', content: 'Workspace settings | CityPulse AI'}, {property: 'og:description', content: 'Manage your Sahiwal profile, account security, notifications and workspace settings.'}, {property: 'og:type', content: 'website'}, {name: 'twitter:card', content: 'summary_large_image'}] }),
 component: SettingsPage,
});
