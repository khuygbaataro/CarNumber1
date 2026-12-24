/**
 * Үйл ажиллагааны чиглэл — mirror of backend/src/utils/sectors.js.
 *
 * Generated from that file, which is the one to edit. A test in the
 * backend compares the two and fails if they drift apart, because a
 * sector the customer can pick but the economist's side cannot read is a
 * silently dropped answer.
 */

export interface Sector {
  code: string;
  label: string;
}

export const SECTORS: Sector[] = [
  { code: 'agriculture', label: 'Хөдөө аж ахуй, ойн аж ахуй, загас барилт, ан агнуур' },
  { code: 'mining', label: 'Уул уурхай, олборлолт' },
  { code: 'manufacturing', label: 'Боловсруулах үйлдвэрлэл' },
  { code: 'utilities', label: 'Цахилгаан, хий, уур, агааржуулалт' },
  { code: 'water_waste', label: 'Усан хангамж; бохир ус, хог, хаягдлын менежмент болон цэвэрлэх үйл ажиллагаа' },
  { code: 'construction', label: 'Барилга, авто зам' },
  { code: 'trade', label: 'Бөөний болон жижиглэн худалдаа; машин, засвар, үйлчилгээ' },
  { code: 'transport', label: 'Тээвэр ба агуулахын үйл ажиллагаа' },
  { code: 'hospitality', label: 'Зочид буудал, байр, сууц болон нийтийн хоолны үйлчилгээ' },
  { code: 'ict', label: 'Мэдээлэл холбоо' },
  { code: 'finance', label: 'Санхүүгийн болон даатгалын үйл ажиллагаа' },
  { code: 'real_estate', label: 'Үл хөдлөх хөрөнгийн үйл ажиллагаа' },
  { code: 'professional', label: 'Мэргэжлийн, шинжлэх ухаан болон техникийн үйл ажиллагаа' },
  { code: 'other_services', label: 'Үйлчилгээний бусад үйл ажиллагаа' },
  { code: 'public_admin', label: 'Төрийн удирдлага, батлан хамгаалах үйл ажиллагаа, албан журмын нийгмийн хамгаалал' },
  { code: 'education', label: 'Боловсрол' },
  { code: 'health', label: 'Хүний эрүүл мэнд, нийгмийн халамжийн үйл ажиллагаа' },
  { code: 'arts', label: 'Урлаг, үзвэр, тоглоом наадам' },
];

export const sectorLabel = (code: string): string =>
  SECTORS.find((s) => s.code === code)?.label || '';
