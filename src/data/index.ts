import { BOOK_RIGHTS, SHAIGIYA_GLOSSARY, type Chapter, type GlossaryTerm, type Track } from './bookMetadata';
import { CHAPTER_ONE, INTRO_CHAPTER } from './chaptersIntroAndCh1';
import { CHAPTER_TWO } from './chaptersCh2';
import { CHAPTER_FOUR, CHAPTER_THREE } from './chaptersCh3And4';

export type { Chapter, GlossaryTerm, Track };
export { BOOK_RIGHTS, SHAIGIYA_GLOSSARY };

export const CHAPTERS: Chapter[] = [
  INTRO_CHAPTER,
  CHAPTER_ONE,
  CHAPTER_TWO,
  CHAPTER_THREE,
  CHAPTER_FOUR,
];

export const ALL_TRACKS: Track[] = CHAPTERS.flatMap((chapter) => chapter.tracks);

export function getTrackById(trackId: string): Track | undefined {
  return ALL_TRACKS.find((track) => track.id === trackId);
}

export function getChapterById(chapterId: string): Chapter | undefined {
  return CHAPTERS.find((chapter) => chapter.id === chapterId);
}
