import type { CSSProperties } from 'react';

import FooterSection from './components/FooterSection/FooterSection';
import HeroSection from './components/HeroSection/HeroSection';
import HistorySection from './components/HistorySection/HistorySection';
import PartnersSection from './components/PartnersSection/PartnersSection';
import ProgrammingSection from './components/ProgrammingSection/ProgrammingSection';
import PublicTopBar from './components/PublicTopBar/PublicTopBar';
import SignupSection from './components/SignupSection/SignupSection';
import StaffSection from './components/StaffSection/StaffSection';

import { useHomepageImages } from './hooks/useHomepageImages';
import { useHomepagePrograms } from './hooks/useHomepagePrograms';
import { useHomepageTeam } from './hooks/useHomepageTeam';
import { useSectionRouting } from './hooks/useSectionRouting';
import { TOP_BAR_HEIGHT } from './utils/homepageSections';

import './PublicHomepage.css';

const themeStyle = { '--home-top-bar-height': `${TOP_BAR_HEIGHT}px` } as CSSProperties;

/**
 * Composes the public homepage and its managed images, programming, and staff sections.
 * @example <PublicHomepage />
 */
export default function PublicHomepage() {
  const imageQuery = useHomepageImages();
  const programQuery = useHomepagePrograms();
  const teamQuery = useHomepageTeam();
  useSectionRouting({ disabled: imageQuery.loading || programQuery.loading || teamQuery.loading });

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
      <StaffSection
        members={teamQuery.members}
        loading={teamQuery.loading}
        error={teamQuery.error}
        onRetry={() => void teamQuery.refresh()}
      />
      <PartnersSection />
      <FooterSection />
    </>
  );

  return (
    <div className="homepage-theme" style={themeStyle}>
      <PublicTopBar />
      <main className="homepage-container">
        {body}
      </main>
    </div>
  );
}
