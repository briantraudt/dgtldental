import { useEffect } from 'react';
import ProductExperience from '@/components/landing/ProductExperience';
import { trackPageView } from '@/lib/tracking';

const Index = () => {
  useEffect(() => {
    trackPageView('/');
  }, []);

  return <ProductExperience />;
};

export default Index;
