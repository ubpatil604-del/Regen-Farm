import { HomeQuickAccessGrid } from '../components/HomeDashboardSections';
import { MinimalCrop3DBanner } from '../components/MinimalCrop3DBanner';

export function DistrictOverview() {
  return (
    <div className="view-stack">
      <MinimalCrop3DBanner height={340} />
      <HomeQuickAccessGrid />
    </div>
  );
}
