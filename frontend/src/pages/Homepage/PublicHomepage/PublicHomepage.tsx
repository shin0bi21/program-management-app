import type { ReactElement } from 'react';

import FooterSection from './components/FooterSection/FooterSection';
import HeroSection from './components/HeroSection/HeroSection';
import HistorySection from './components/HistorySection/HistorySection';
import HomepageWave from './components/HomepageWave/HomepageWave';
import PartnersSection from './components/PartnersSection/PartnersSection';
import ProgrammingSection from './components/ProgrammingSection/ProgrammingSection';
import PublicTopBar from './components/PublicTopBar/PublicTopBar';
import SignupSection from './components/SignupSection/SignupSection';
import TeamSection from './components/TeamSection/TeamSection';

import { useHomepageImages } from './hooks/useHomepageImages';
import { useHomepagePrograms } from './hooks/useHomepagePrograms';
import { useSectionRouting } from './hooks/useSectionRouting';

import './PublicHomepage.css';

/**
 * Composes the public homepage and its managed images and programming sections.
 * @example <PublicHomepage />
 */
export default function PublicHomepage(): ReactElement {
  const imageQuery = useHomepageImages();
  const programQuery = useHomepagePrograms();
  useSectionRouting({ disabled: imageQuery.loading || programQuery.loading });

  // Page body.
  const body = (
    <>
      <HeroSection
        photos={imageQuery.images}
        loading={imageQuery.loading}
        error={imageQuery.error}
        onRetry={() => void imageQuery.refresh()}
      />
      <ProgrammingSection
        programs={programQuery.programs}
        loading={programQuery.loading}
        error={programQuery.error}
        onRetry={() => void programQuery.refresh()}
      />
      <HomepageWave side="right" />
      <SignupSection />
      <HomepageWave side="left" />
      <HistorySection />
      <TeamSection />
      <HomepageWave side="right" />
      <PartnersSection />
      <FooterSection />
    </>
  );

  return (
    <div className="homepage-theme">
      <PublicTopBar />
      <main className="homepage-container">
        {body}
      </main>
    </div>
  );
}
