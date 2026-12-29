import {currentBaseYear, reportYear, schoolYearLabel} from '~/helpers/school-year';

const fall = new Date(2026, 9, 1);
const winter = new Date(2027, 1, 1);
const spring = new Date(2027, 3, 1);

describe('helpers/school-year', () => {
    it('starts the school year in July', () => {
        expect(currentBaseYear(new Date(2026, 5, 30))).toBe(2025);
        expect(currentBaseYear(new Date(2026, 6, 1))).toBe(2026);
    });
    it('labels a school year', () => {
        expect(schoolYearLabel(2026)).toBe('2026\u201327');
        expect(schoolYearLabel(2099)).toBe('2099\u201300');
    });
    it('asks about this year, or the coming one from April to June', () => {
        expect(reportYear('', fall)).toEqual({baseYear: 2026, tense: 'current'});
        expect(reportYear('', winter)).toEqual({baseYear: 2026, tense: 'current'});
        expect(reportYear('', spring)).toEqual({baseYear: 2027, tense: 'next'});
        expect(reportYear('', new Date(2027, 6, 1))).toEqual({baseYear: 2027, tense: 'current'});
    });
    it('uses the year in the link when it is last, this or next year', () => {
        expect(reportYear('?year=2025', fall)).toEqual({baseYear: 2025, tense: 'past'});
        expect(reportYear('?from=popup&year=2026', spring)).toEqual({baseYear: 2026, tense: 'current'});
        expect(reportYear('?year=2027', fall)).toEqual({baseYear: 2027, tense: 'next'});
        expect(reportYear('?year=1999', fall)).toEqual({baseYear: 2026, tense: 'current'});
    });
});
