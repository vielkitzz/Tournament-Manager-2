import { PageContainer } from '@/components/PageContainer';
import { PageHeader } from '@/components/PageHeader';
import SkinSelector from '@/components/SkinSelector';
export default function SkinsPage() {
  return <PageContainer width="padrao" className="space-y-6"><PageHeader title="Skins" description="Escolha sua identidade visual ou crie uma skin do seu jeito." /><SkinSelector /></PageContainer>;
}
