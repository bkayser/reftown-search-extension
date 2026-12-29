// Real menu labels and ids from the live forms (2026-12-29). People are made up.
const m = (s) => s.split('|').map((x) => { const i = x.indexOf('='); return { value: x.slice(0, i), label: x.slice(i + 1) }; });
const zone = m('1=Bend/Central Oregon|23=Coast|3=Corvallis/Albany|25=Eastern Oregon|5=Eugene|7=Gorge|32=Klamath Falls|9=Longview|11=Portland Metro|13=Roseburg|15=Salem|17=Southern Oregon|19=Vancouver/SW Wa');
const level = m('5=Review|9=Level 1|11=Level 2|13=Level 3|15=Level 4|17=Level 5|19=Level 6|21=Level 7|23=Level 8|25=Level 9|27=Level 10');
const assignors = m('901=Lindqvist, Geoffrey|902=Okafor, Dana');
export const gameOptions = {
  Weekday: m('7=Sunday|1=Monday|2=Tuesday|3=Wednesday|4=Thursday|5=Friday|6=Saturday'),
  Level: m('141=U08|119=U09|117=U10|137=U11|57=U12|19=U13|21=U14|23=U15|25=U16|27=U17|33=U18|29=U19|121=Standby Ref|146=Mentor'),
  Type: m('1=Boys|2=Girls|5=Coed'),
  GameLeague: m('239=PCL|266=SCL|240=SCL Premier|236=RCL North 1|234=RCL North 2|195=Division 1'),
  Zone: zone, OfficialLevel: level,
  CrewType: m('1=Single|3=Diagonal|5=Diagonal+4th'),
  DutyTitle: m('1=Center|2=AR1|3=AR2|17=4th|-1=Ref Mentor'),
  AssignedBy: assignors, OwnedBy: assignors, UpdatedBy: assignors,
};
export const officialOptions = {
  Zone: zone, OfficialLevel: level, Gender: m('-1=Unspecified|1=Male|2=Female|3=X'),
  PayorLeague: m('7=OYSA Leagues|33=OYSA ODP|9=S5 - CUSC|25=S5 - NCSC'),
  Registered: m('X=Not Registered|1=Registered|1.1=Registered--Not Paid|1.2=Registered--Paid'),
};
const e = (s) => m(s).map(({ value, label }) => ({ id: value, name: label }));
const teams = e('301=Westside Metros 14B Red|302=Westside Metros 12G Blue|303=Eugene Metro 14B|304=CUSC 11B Green');
export const directory = {
  payors: e('18125=CUSC|18159=NCSC|15863=OYSA Dev. Acad.|7097=OYSA Fall League|15853=OYSA State Cup|18129=TVYSL'),
  homes: teams, visitors: teams,
  locations: e('4593=7th Avenue Park|2057=Adrienne C. Nelson Stadium|9=Bend FC Timbers Soccer Complex'),
  officials: e('501=Kowalczyk, Joseph|502=Kowalczyk, Karen|503=Moreau, William "Bill"|504=Park, Chris|505=Park, Christina'),
};
export const gamesCtx = { options: gameOptions, directory };
export const officialsCtx = { options: officialOptions, gameOptions, directory };
