import { useEffect } from 'react';
import GuidedChat from '@/components/landing/GuidedChat';
import { browserReferralCandidate } from '@/lib/referral';
import { trackPageView } from '@/lib/tracking';

const Index = () => {
  useEffect(() => {
    browserReferralCandidate();
    trackPageView('/');
  }, []);

  return <GuidedChat />;
};

export default Index;
