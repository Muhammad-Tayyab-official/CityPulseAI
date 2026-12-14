import { createFileRoute } from '@tanstack/react-router';
import { AssistantPage } from '@/components/citypulse/ai-pages';
export const Route = createFileRoute('/assistant')({
  head: () => ({
    meta: [
      { title: 'CityPulse AI civic assistant | CityPulse AI' },
      { name: 'description', content: 'Role-scoped AI civic assistant grounded in authorized Sahiwal infrastructure records.' },
      { property: 'og:title', content: 'CityPulse AI civic assistant | CityPulse AI' },
      { property: 'og:description', content: 'Role-scoped AI civic assistant grounded in authorized Sahiwal infrastructure records.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: AssistantPage,
});
