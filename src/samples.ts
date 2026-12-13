/**
 * Homepage sample books. Each one was made by the real pipeline, start to finish, from "photos" of fictional
 * people and pets (generated, nobody real), then copied into public/samples/books/<slug> with
 * scripts/export-sample-book.ts. Nothing was retouched: this is exactly the finish a parent gets.
 */
export interface SampleBook {
  slug: string
  title: string
  /** Who is in it, for the card. */
  cast: string
  age: number
  /** Image files inside public/samples/books/<slug>. */
  cover: string
  heroPhoto: string
  heroArt: string
}

export const SAMPLE_BOOKS: SampleBook[] = [
  { slug: 'mika-star', title: 'כּוֹכָב קָטָן בַּגִּינָּה שֶׁל מִיקָה', cast: 'מיקה והכלב שוקו', age: 4, cover: '1.jpg', heroPhoto: '14.jpg', heroArt: '15.jpg' },
  { slug: 'itay-savta', title: 'הוֹפ! טְרַח! הַבָּצֵק בָּרַח!', cast: 'איתי וסבתא רותי', age: 3, cover: '1.jpg', heroPhoto: '14.jpg', heroArt: '15.jpg' },
  { slug: 'omer-pilpel', title: 'פִּיַּית הַשִּׁינַּיִם שֶׁל פִּלְפֵּל', cast: 'עומר והחתול פלפל', age: 5, cover: '1.jpg', heroPhoto: '14.jpg', heroArt: '15.jpg' },
]
