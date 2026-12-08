import type { ReactElement } from 'react';

import FooterSection from './components/FooterSection/FooterSection';
import HeroSection from './components/HeroSection/HeroSection';
import HistorySection from './components/HistorySection/HistorySection';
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
      <SignupSection />
      <HistorySection />
      <TeamSection />
      <PartnersSection />
      <FooterSection />
    </>
  );

  return (
    <div className="homepage-theme">
      <PublicTopBar />
      <main className="homepage-container">
        {body}
        <svg className="homepage-edge-wave" viewBox="0 0 60 1200" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path className="homepage-edge-wave__cream" d="M60 0H16C6 20 6 40 16 60S26 100 16 120S6 160 16 180S26 220 16 240S6 280 16 300S26 340 16 360S6 400 16 420S26 460 16 480S6 520 16 540S26 580 16 600S6 640 16 660S26 700 16 720S6 760 16 780S26 820 16 840S6 880 16 900S26 940 16 960S6 1000 16 1020S26 1060 16 1080S6 1120 16 1140S26 1180 16 1200H60Z" />
          <path className="homepage-edge-wave__orange" d="M60 0H30C22 20 22 40 30 60S38 100 30 120S22 160 30 180S38 220 30 240S22 280 30 300S38 340 30 360S22 400 30 420S38 460 30 480S22 520 30 540S38 580 30 600S22 640 30 660S38 700 30 720S22 760 30 780S38 820 30 840S22 880 30 900S38 940 30 960S22 1000 30 1020S38 1060 30 1080S22 1120 30 1140S38 1180 30 1200H60Z" />
          <path className="homepage-edge-wave__navy" d="M60 0H44C38 20 38 40 44 60S50 100 44 120S38 160 44 180S50 220 44 240S38 280 44 300S50 340 44 360S38 400 44 420S50 460 44 480S38 520 44 540S50 580 44 600S38 640 44 660S50 700 44 720S38 760 44 780S50 820 44 840S38 880 44 900S50 940 44 960S38 1000 44 1020S50 1060 44 1080S38 1120 44 1140S50 1180 44 1200H60Z" />
        </svg>
      </main>
    </div>
  );
}
