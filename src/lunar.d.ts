declare module 'lunar-javascript' {
  export const Solar: {
    fromYmd: (year: number, month: number, day: number) => {
      getLunar: () => {
        getDayInChinese: () => string;
        getMonthInChinese: () => string;
        getJieQi: () => string;
        getFestivals: () => string[];
        getYearInGanZhi: () => string;
        getYearShengXiao: () => string;
      };
      getFestivals: () => string[];
    };
  };
  export const Lunar: any;
  export const HolidayUtil: any;
}
