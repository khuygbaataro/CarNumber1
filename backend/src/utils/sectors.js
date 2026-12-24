/**
 * Үйл ажиллагааны чиглэл — the sector list the applicant picks from.
 *
 * Taken verbatim from the showroom's own screens, in their order. The
 * wording is not paraphrased: an economist reading a report should see the
 * same words they see everywhere else.
 *
 * Deliberately NOT in here: income benchmarks per sector. Reconciling a
 * statement against "what a business like this usually earns" needs real
 * figures from somebody who has them. Inventing them would put a number in
 * front of an economist that nothing stands behind. Until those arrive the
 * sector travels with the file as context — for the economist and for the
 * assistant's prompt — and no arithmetic is done with it.
 */

const SECTORS = [
  { code: 'agriculture', label: 'Хөдөө аж ахуй, ойн аж ахуй, загас барилт, ан агнуур' },
  { code: 'mining', label: 'Уул уурхай, олборлолт' },
  { code: 'manufacturing', label: 'Боловсруулах үйлдвэрлэл' },
  { code: 'utilities', label: 'Цахилгаан, хий, уур, агааржуулалт' },
  {
    code: 'water_waste',
    label: 'Усан хангамж; бохир ус, хог, хаягдлын менежмент болон цэвэрлэх үйл ажиллагаа',
  },
  { code: 'construction', label: 'Барилга, авто зам' },
  { code: 'trade', label: 'Бөөний болон жижиглэн худалдаа; машин, засвар, үйлчилгээ' },
  { code: 'transport', label: 'Тээвэр ба агуулахын үйл ажиллагаа' },
  { code: 'hospitality', label: 'Зочид буудал, байр, сууц болон нийтийн хоолны үйлчилгээ' },
  { code: 'ict', label: 'Мэдээлэл холбоо' },
  { code: 'finance', label: 'Санхүүгийн болон даатгалын үйл ажиллагаа' },
  { code: 'real_estate', label: 'Үл хөдлөх хөрөнгийн үйл ажиллагаа' },
  { code: 'professional', label: 'Мэргэжлийн, шинжлэх ухаан болон техникийн үйл ажиллагаа' },
  { code: 'other_services', label: 'Үйлчилгээний бусад үйл ажиллагаа' },
  {
    code: 'public_admin',
    label: 'Төрийн удирдлага, батлан хамгаалах үйл ажиллагаа, албан журмын нийгмийн хамгаалал',
  },
  { code: 'education', label: 'Боловсрол' },
  { code: 'health', label: 'Хүний эрүүл мэнд, нийгмийн халамжийн үйл ажиллагаа' },
  { code: 'arts', label: 'Урлаг, үзвэр, тоглоом наадам' },
];

const SECTOR_CODES = SECTORS.map((s) => s.code);

const sectorLabel = (code) => SECTORS.find((s) => s.code === code)?.label || '';

const isSector = (code) => SECTOR_CODES.includes(code);

module.exports = { SECTORS, SECTOR_CODES, sectorLabel, isSector };
