import type { HomepageImage } from '../../../../../../../backend/src/contracts/homepage/homepage.schemas';

export type HeroImage = Pick<HomepageImage, 'id' | 'imageUrl' | 'mobileUrl' | 'altText' | 'caption'>;
