import type { HomepageImage } from '../../../../../../../backend/src/features/homepage/common/contracts/homepage.schemas';

export type HeroImage = Pick<HomepageImage, 'id' | 'imageUrl' | 'mobileUrl' | 'altText' | 'caption'>;
