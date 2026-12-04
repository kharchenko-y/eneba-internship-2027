// Activation guidance for the Night Arcade demo. The steps mirror how each
// store usually redeems a code, but every key sold here is fictional: nothing
// on this page talks to, or makes a claim about, a real store account.

export type ActivationGuide = {
  store: string;
  account: string;
  steps: string[];
};

export const activationGuides: Record<string, ActivationGuide> = {
  steam: {
    store: 'Steam',
    account: 'a Steam account',
    steps: [
      'Open the Steam client and sign in.',
      'Choose Games, then Activate a Product on Steam.',
      'Paste the key from your Night Arcade receipt and confirm.',
    ],
  },
  gog: {
    store: 'GOG',
    account: 'a GOG account',
    steps: [
      'Sign in to GOG in your browser or in GOG Galaxy.',
      'Open the code redemption page from your account menu.',
      'Paste the key from your Night Arcade receipt and confirm.',
    ],
  },
  xbox: {
    store: 'Xbox',
    account: 'a Microsoft account',
    steps: [
      'Sign in to the Microsoft Store or your Xbox console.',
      'Choose Redeem a code.',
      'Enter the key from your Night Arcade receipt and confirm.',
    ],
  },
  playstation: {
    store: 'PlayStation',
    account: 'a PlayStation account',
    steps: [
      'Sign in to PlayStation Store on your console or in a browser.',
      'Choose Redeem codes from the store menu.',
      'Enter the key from your Night Arcade receipt and confirm.',
    ],
  },
};

export const demoActivationNote = 'This is a fictional demo. Night Arcade keys start with DEMO- and cannot be redeemed in any real store.';

export type RegionGuidance = { label: string; explanation: string };

const regionGuidance: Record<string, RegionGuidance> = {
  global: {
    label: 'Global',
    explanation: 'Activates in any country where the store is available.',
  },
  europe: {
    label: 'Europe only',
    explanation: 'Activates only on store accounts registered in a European country. Check your account region before buying.',
  },
  'north-america': {
    label: 'North America only',
    explanation: 'Activates only on store accounts registered in the United States or Canada. Check your account region before buying.',
  },
};

export function regionCompatibility(region: string | null): RegionGuidance | null {
  return region === null ? null : regionGuidance[region] ?? null;
}

export function activationGuide(platform: string | null): ActivationGuide | null {
  return platform === null ? null : activationGuides[platform] ?? null;
}
