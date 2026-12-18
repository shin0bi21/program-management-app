import type { HomepageImage } from '../../../../../../../backend/src/features/homepage/contracts/homepage.schemas';

export type HeroImage = Pick<HomepageImage, 'id' | 'imageUrl' | 'mobileUrl' | 'altText' | 'caption'>;
