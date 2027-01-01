// Writes out/cities_all.csv from the npm package all-the-cities (GeoNames, CC BY 4.0). First: npm install all-the-cities
import { writeFileSync } from 'node:fs'; import cities from 'all-the-cities';
writeFileSync('out/cities_all.csv', 'cc,lat,lon,pop,fc,name\n' + cities.filter(c => c.population > 1).map(c => [c.country, c.loc.coordinates[1], c.loc.coordinates[0], c.population, c.featureCode, JSON.stringify(c.name).replace(/\\"/g, '""')].join(',')).join('\n'));
