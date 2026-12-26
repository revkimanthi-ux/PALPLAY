import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  downloadPermissions,
  episodes,
  genres,
  homepageCategories,
  movieGenres,
  movies,
  seasons,
  streamingProviders,
  streamingSources,
  subscriptionPlans,
  subtitles,
  televisionShows,
} from './schema.ts';

// Seed script uses idempotent checks so re-running never duplicates records.
export async function seedDatabaseIfEmpty(): Promise<{ seeded: boolean; message: string }> {
  const existingGenres = await db.select({ count: sql<number>`count(*)::int` }).from(genres);
  const existingMovies = await db.select({ count: sql<number>`count(*)::int` }).from(movies);

  if ((existingMovies[0]?.count ?? 0) > 0 && (existingGenres[0]?.count ?? 0) > 0) {
    return { seeded: false, message: 'Catalog already populated.' };
  }

  // 1. Genres
  const genreDefs = [
    { name: 'Action & Adventure', slug: 'action' },
    { name: 'Sci-Fi', slug: 'sci-fi' },
    { name: 'Drama', slug: 'drama' },
    { name: 'Thriller', slug: 'thriller' },
    { name: 'Documentary', slug: 'documentary' },
    { name: 'Comedy', slug: 'comedy' },
    { name: 'Animation', slug: 'animation' },
    { name: 'Family & Kids', slug: 'family' },
    { name: 'African Cinema', slug: 'african-cinema' },
    { name: 'Crime', slug: 'crime' },
  ];

  for (const g of genreDefs) {
    await db.insert(genres).values(g).onConflictDoNothing({ target: genres.slug });
  }
  const allGenres = await db.select().from(genres);
  const genreBySlug = new Map(allGenres.map((g) => [g.slug, g.id]));

  // 2. Homepage Categories (matching PALPLAY navigation blueprint)
  const categoryDefs = [
    { title: 'Trending Movies', slug: 'trending-movies', sortOrder: 1 },
    { title: 'Popular TV Shows', slug: 'popular-tv', sortOrder: 2 },
    { title: 'Recently Added', slug: 'recently-added', sortOrder: 3 },
    { title: 'Recommended For You', slug: 'recommended', sortOrder: 4 },
    { title: 'Popular African Cinema', slug: 'african-cinema', sortOrder: 5 },
    { title: 'Action & Adventure', slug: 'action', sortOrder: 6 },
    { title: 'Comedy', slug: 'comedy', sortOrder: 7 },
    { title: 'Drama', slug: 'drama', sortOrder: 8 },
    { title: 'Science Fiction', slug: 'sci-fi', sortOrder: 9 },
    { title: 'Documentaries', slug: 'documentary', sortOrder: 10 },
    { title: 'Animation', slug: 'animation', sortOrder: 11 },
    { title: 'Family & Kids', slug: 'family', sortOrder: 12 },
  ];
  for (const c of categoryDefs) {
    await db.insert(homepageCategories).values(c).onConflictDoNothing({ target: homepageCategories.slug });
  }

  // 3. Future Monetization Plan Blueprint (inactive payment processing)
  const planDefs = [
    {
      code: 'free',
      name: 'Free Access',
      billingCadence: 'free',
      monthlyPriceUsd: 0,
      maxQuality: '720p',
      offlineDownloadsAllowed: false,
      adsEnabled: true,
    },
    {
      code: 'ad_supported',
      name: 'PALPLAY Plus (Ad-Supported)',
      billingCadence: 'monthly',
      monthlyPriceUsd: 3.99,
      maxQuality: '1080p',
      offlineDownloadsAllowed: true,
      adsEnabled: true,
    },
    {
      code: 'premium_monthly',
      name: 'PALPLAY Cinema (Monthly)',
      billingCadence: 'monthly',
      monthlyPriceUsd: 8.99,
      maxQuality: '4K',
      offlineDownloadsAllowed: true,
      adsEnabled: false,
    },
    {
      code: 'premium_annual',
      name: 'PALPLAY Cinema (Annual)',
      billingCadence: 'annual',
      monthlyPriceUsd: 7.49,
      maxQuality: '4K',
      offlineDownloadsAllowed: true,
      adsEnabled: false,
    },
  ];
  for (const p of planDefs) {
    await db.insert(subscriptionPlans).values(p).onConflictDoNothing({ target: subscriptionPlans.code });
  }

  // 4. Streaming Providers (honest licensed-partner architecture — no fake URLs)
  const providerDefs = [
    {
      name: 'PALPLAY Originals CDN',
      slug: 'palplay-originals',
      providerType: 'first_party',
      websiteUrl: null,
      supportsDrm: true,
      supportsOffline: true,
      isActive: true,
      apiConfigured: true,
      notes: 'First-party infrastructure for licensed independent releases. Assign verified HLS/DASH/MP4 manifest URLs via the Admin console.',
    },
    {
      name: 'Pan-African Indie Syndicate',
      slug: 'pan-african-indie',
      providerType: 'licensed_partner',
      websiteUrl: null,
      supportsDrm: false,
      supportsOffline: true,
      isActive: true,
      apiConfigured: false,
      notes: 'Authorised regional cinema distribution interface. Configure partner manifest endpoint when onboarding.',
    },
    {
      name: 'Open Cinema Archive',
      slug: 'open-cinema-archive',
      providerType: 'open_license',
      websiteUrl: null,
      supportsDrm: false,
      supportsOffline: true,
      isActive: true,
      apiConfigured: false,
      notes: 'Supports Creative Commons and public-domain master streams configured by administrators.',
    },
  ];
  for (const pr of providerDefs) {
    await db.insert(streamingProviders).values(pr).onConflictDoNothing({ target: streamingProviders.slug });
  }
  const allProviders = await db.select().from(streamingProviders);
  const providerBySlug = new Map(allProviders.map((p) => [p.slug, p.id]));

  // 5. Movies (6 priority slots use bespoke generated assets; additional entries use clean vector editorial artwork)
  const movieDefs = [
    {
      title: 'Rift Horizon',
      originalTitle: 'Rift Horizon',
      slug: 'rift-horizon',
      tagline: 'Beyond the escarpment, tomorrow already arrived.',
      overview:
        'An atmospheric cartographer sent to survey deep geothermal faults across the Great Rift Valley uncovers a buried signal array built decades before her agency existed. Racing incoming seasonal storms, she must decide whether to transmit the coordinates or seal the ridge.',
      posterUrl: '/src/assets/images/hero_rift_horizon_1798297420710.jpg',
      backdropUrl: '/src/assets/images/hero_rift_horizon_1798297420710.jpg',
      posterPalette: '#0B1324|#172554|#3B82F6',
      posterMotif: 'horizon',
      releaseDate: '2026-09-18',
      releaseYear: 2026,
      runtimeMinutes: 134,
      rating: 8.7,
      maturityRating: 'PG-13',
      language: 'English',
      country: 'Kenya',
      director: 'Amara Ochieng',
      castMembers: ['Wanjiku Mwangi', 'David Karanja', 'Thabo Mokoena', 'Aisha Suleiman'],
      productionCompanies: ['Riftline Pictures', 'PALPLAY Studios'],
      keywords: ['geothermal', 'expedition', 'rift valley', 'signal', 'mystery'],
      categories: ['trending-movies', 'recently-added', 'recommended', 'african-cinema', 'sci-fi'],
      featured: true,
      trendingScore: 99,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['sci-fi', 'african-cinema', 'drama'],
    },
    {
      title: 'Nairobi After Rain',
      originalTitle: 'Nairobi After Rain',
      slug: 'nairobi-after-rain',
      tagline: 'Every reflection hides a second witness.',
      overview:
        'During a relentless November monsoon, a retired night-shift archivist and a rookie investigator trace missing shipping manifests linking a quiet jazz lounge on Moi Avenue to a coastal salvage operation.',
      posterUrl: '/src/assets/images/poster_nairobi_midnight_1798297420755.jpg',
      backdropUrl: '/src/assets/images/poster_nairobi_midnight_1798297420755.jpg',
      posterPalette: '#080C18|#1E293B|#2563EB',
      posterMotif: 'noir',
      releaseDate: '2026-06-12',
      releaseYear: 2026,
      runtimeMinutes: 118,
      rating: 8.4,
      maturityRating: 'R',
      language: 'Swahili',
      country: 'Kenya',
      director: 'Kelvin Mutua',
      castMembers: ['Samuel Kimani', 'Zainab Hassan', 'Brian Otieno', 'Grace Wairimu'],
      productionCompanies: ['Highland Noir Collective'],
      keywords: ['detective', 'noir', 'rain', 'jazz', 'nairobi'],
      categories: ['trending-movies', 'recommended', 'african-cinema', 'drama'],
      featured: false,
      trendingScore: 94,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['crime', 'thriller', 'african-cinema'],
    },
    {
      title: 'Echoes of the Serengeti',
      originalTitle: 'Echoes of the Serengeti',
      slug: 'echoes-of-the-serengeti',
      tagline: 'Listen after dark and the plains speak.',
      overview:
        'Filmed across four consecutive dry seasons using low-light optical rigs, this meditative documentary follows acoustic ecologists and Maasai rangers tracking nocturnal elephant corridors under unpolluted East African skies.',
      posterUrl: '/src/assets/images/poster_serengeti_echoes_1798297419047.jpg',
      backdropUrl: '/src/assets/images/poster_serengeti_echoes_1798297419047.jpg',
      posterPalette: '#0D1321|#2E1A18|#D97706',
      posterMotif: 'savanna',
      releaseDate: '2026-03-22',
      releaseYear: 2026,
      runtimeMinutes: 96,
      rating: 8.9,
      maturityRating: 'PG',
      language: 'English',
      country: 'Tanzania',
      director: 'Neema Mwasaga',
      castMembers: ['Joseph ole Kiprop', 'Dr. Fatuma Ally'],
      productionCompanies: ['Eastlight Docs'],
      keywords: ['wildlife', 'night sky', 'conservation', 'elephants', 'nature'],
      categories: ['trending-movies', 'recently-added', 'african-cinema', 'documentary', 'family'],
      featured: false,
      trendingScore: 91,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['documentary', 'african-cinema', 'family'],
    },
    {
      title: 'Orbital Relay 9',
      originalTitle: 'Orbital Relay 9',
      slug: 'orbital-relay-9',
      tagline: 'Six hundred kilometers up, silence is the loudest fault.',
      overview:
        'When a micrometeoroid severs the laser downlink aboard an international climate observatory, two flight engineers have fourteen hours of battery reserve to manually realign the optical boom before reentry drift takes hold.',
      posterUrl: '/src/assets/images/poster_orbital_relay_1798297419282.jpg',
      backdropUrl: '/src/assets/images/poster_orbital_relay_1798297419282.jpg',
      posterPalette: '#060A14|#0F2544|#60A5FA',
      posterMotif: 'orbit',
      releaseDate: '2025-11-14',
      releaseYear: 2025,
      runtimeMinutes: 126,
      rating: 8.5,
      maturityRating: 'PG-13',
      language: 'English',
      country: 'United Kingdom',
      director: 'Hannah Patel',
      castMembers: ['Daniel Boateng', 'Clara Lindqvist', 'Kenji Takahashi'],
      productionCompanies: ['Meridian Frame'],
      keywords: ['space', 'astronaut', 'station', 'survival', 'orbit'],
      categories: ['trending-movies', 'recommended', 'sci-fi', 'action'],
      featured: false,
      trendingScore: 92,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['sci-fi', 'action', 'thriller'],
    },
    {
      title: 'Harbor of Salt',
      originalTitle: 'Bandari ya Chumvi',
      slug: 'harbor-of-salt',
      tagline: 'Tides return what pride leaves behind.',
      overview:
        'Returning to Lamu after twelve years abroad to settle her grandfather’s boatyard, a marine architect clashes with a veteran dhow builder over whether to restore the timber hulls or sell the waterfront to developers.',
      posterUrl: '/src/assets/images/poster_coastal_rhythm_1798297421099.jpg',
      backdropUrl: '/src/assets/images/poster_coastal_rhythm_1798297421099.jpg',
      posterPalette: '#1E1A16|#273647|#D4A373',
      posterMotif: 'arch',
      releaseDate: '2026-01-30',
      releaseYear: 2026,
      runtimeMinutes: 109,
      rating: 8.2,
      maturityRating: 'PG',
      language: 'Swahili',
      country: 'Kenya',
      director: 'Salim Bakari',
      castMembers: ['Amina Mohamed', 'Hassan Omar', 'Miriam Njoroge'],
      productionCompanies: ['Coastline Cinema'],
      keywords: ['lamu', 'ocean', 'family', 'architecture', 'swahili'],
      categories: ['recently-added', 'recommended', 'african-cinema', 'drama'],
      featured: false,
      trendingScore: 86,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['drama', 'african-cinema'],
    },
    {
      title: 'Red Clay Mile',
      originalTitle: 'Red Clay Mile',
      slug: 'red-clay-mile',
      tagline: 'At 2,400 meters, the morning belongs to the patient.',
      overview:
        'Follows three unsponsored highland runners training along misty dawn trails in Iten as they build toward a single national trial shot against veteran champions.',
      posterUrl: '/src/assets/images/poster_savannah_runners_1798297420284.jpg',
      backdropUrl: '/src/assets/images/poster_savannah_runners_1798297420284.jpg',
      posterPalette: '#1C1410|#442619|#F59E0B',
      posterMotif: 'track',
      releaseDate: '2025-10-08',
      releaseYear: 2025,
      runtimeMinutes: 114,
      rating: 8.3,
      maturityRating: 'PG',
      language: 'English',
      country: 'Kenya',
      director: 'Peter Chebet',
      castMembers: ['Kipchoge Langat', 'Beatrice Jerono', 'Noah Rotich'],
      productionCompanies: ['Escarpment Films'],
      keywords: ['running', 'athletics', 'highlands', 'inspiration', 'sports'],
      categories: ['trending-movies', 'african-cinema', 'drama', 'action'],
      featured: false,
      trendingScore: 88,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['drama', 'action', 'african-cinema'],
    },
    {
      title: 'Lagos Express',
      originalTitle: 'Lagos Express',
      slug: 'lagos-express',
      tagline: 'One courier. Nine bridges. Zero traffic breaks.',
      overview:
        'A sharp-witted bike dispatcher accidentally swaps a caterer’s tiffin box with a film director’s master hard drive hours before a festival premiere, kicking off a high-energy chase across Victoria Island.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#140F2D|#312E81|#6366F1',
      posterMotif: 'velocity',
      releaseDate: '2026-04-03',
      releaseYear: 2026,
      runtimeMinutes: 102,
      rating: 7.9,
      maturityRating: 'PG-13',
      language: 'English',
      country: 'Nigeria',
      director: 'Tunde Adeyemi',
      castMembers: ['Chidi Okafor', 'Bisi Ogunleye', 'Emeka Nwosu'],
      productionCompanies: ['Third Mainland Studios'],
      keywords: ['comedy', 'chase', 'lagos', 'dispatch', 'cinema'],
      categories: ['trending-movies', 'comedy', 'action', 'african-cinema'],
      featured: false,
      trendingScore: 84,
      availabilityStatus: 'coming_soon',
      offlinePermitted: false,
      genres: ['comedy', 'action', 'african-cinema'],
    },
    {
      title: 'Clockwork Baobab',
      originalTitle: 'Clockwork Baobab',
      slug: 'clockwork-baobab',
      tagline: 'Every seed carries a blueprint of the forest.',
      overview:
        'A hand-crafted animated fable following an inventive young tinker who repairs an ancient wind-powered sanctuary inside a hollow baobab before the dry wind arrives.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#0D1F22|#1E3A5F|#38BDF8',
      posterMotif: 'botanical',
      releaseDate: '2026-05-15',
      releaseYear: 2026,
      runtimeMinutes: 88,
      rating: 8.6,
      maturityRating: 'G',
      language: 'English',
      country: 'Ghana',
      director: 'Ama Mensah',
      castMembers: ['Kwame Asante', 'Efua Darko'],
      productionCompanies: ['Sunbird Animation'],
      keywords: ['animation', 'fable', 'kids', 'forest', 'invention'],
      categories: ['recently-added', 'recommended', 'animation', 'family', 'african-cinema'],
      featured: false,
      trendingScore: 89,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['animation', 'family', 'african-cinema'],
    },
    {
      title: 'Sunday at Mama’s',
      originalTitle: 'Sunday at Mama’s',
      slug: 'sunday-at-mamas',
      tagline: 'Everyone brought advice. Nobody brought the charcoal.',
      overview:
        'Three fiercely competitive siblings attempt to host a surprise retirement lunch while hiding the fact that they each invited a different neighborhood rival.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#1F1219|#3B1D38|#A855F7',
      posterMotif: 'geometry',
      releaseDate: '2025-12-20',
      releaseYear: 2025,
      runtimeMinutes: 98,
      rating: 7.7,
      maturityRating: 'PG',
      language: 'English',
      country: 'South Africa',
      director: 'Lerato Dlamini',
      castMembers: ['Sipho Ndlovu', 'Nandi Khumalo', 'Tshepo Mahlangu'],
      productionCompanies: ['Karoo Comedy Lab'],
      keywords: ['family', 'comedy', 'dinner', 'siblings'],
      categories: ['comedy', 'family', 'recommended'],
      featured: false,
      trendingScore: 76,
      availabilityStatus: 'coming_soon',
      offlinePermitted: false,
      genres: ['comedy', 'family'],
    },
    {
      title: 'Under the Glass Reef',
      originalTitle: 'Under the Glass Reef',
      slug: 'under-the-glass-reef',
      tagline: 'Mapping the living architecture of the Indian Ocean.',
      overview:
        'Marine biologists deploy autonomous macro cameras across Zanzibar’s coral nurseries to document how heat-resilient reefs regenerate over 18 months.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#061A26|#0C4A6E|#0EA5E9',
      posterMotif: 'wave',
      releaseDate: '2026-02-11',
      releaseYear: 2026,
      runtimeMinutes: 84,
      rating: 8.4,
      maturityRating: 'G',
      language: 'English',
      country: 'Tanzania',
      director: 'Omar Juma',
      castMembers: ['Dr. Halima Nassor'],
      productionCompanies: ['Blue Current Films'],
      keywords: ['ocean', 'coral', 'science', 'climate', 'documentary'],
      categories: ['documentary', 'family', 'recently-added'],
      featured: false,
      trendingScore: 79,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['documentary', 'family'],
    },
    {
      title: 'The Quiet Cartographer',
      originalTitle: 'The Quiet Cartographer',
      slug: 'the-quiet-cartographer',
      tagline: 'Drawn by hand. Remembered forever.',
      overview:
        'In 1978, a railway surveyor discovers an unmarked coastal spur missing from colonial charts and sets out with his apprentice to interview the townspeople who built it.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#161412|#2C2520|#94A3B8',
      posterMotif: 'compass',
      releaseDate: '2026-07-02',
      releaseYear: 2026,
      runtimeMinutes: 121,
      rating: 8.1,
      maturityRating: 'PG',
      language: 'French',
      country: 'Senegal',
      director: 'Moussa Diop',
      castMembers: ['Ousmane Ndiaye', 'Fatou Sow'],
      productionCompanies: ['Dakar Frame'],
      keywords: ['history', 'maps', 'railway', 'memory'],
      categories: ['drama', 'african-cinema', 'recently-added'],
      featured: false,
      trendingScore: 78,
      availabilityStatus: 'coming_soon',
      offlinePermitted: false,
      genres: ['drama', 'african-cinema'],
    },
    {
      title: 'Paper Cranes Over Kyoto',
      originalTitle: '京都の折り鶴',
      slug: 'paper-cranes-over-kyoto',
      tagline: 'Small hands fold wide skies.',
      overview:
        'An enchanting animated anthology about a curious lantern maker’s granddaughter who travels through four seasonal paper towns searching for a lost melody.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#19142B|#3B2158|#8B5CF6',
      posterMotif: 'origami',
      releaseDate: '2025-09-05',
      releaseYear: 2025,
      runtimeMinutes: 94,
      rating: 8.5,
      maturityRating: 'G',
      language: 'Japanese',
      country: 'Japan',
      director: 'Aoi Nakamura',
      castMembers: ['Mina Sato', 'Haruto Ito'],
      productionCompanies: ['Kaze Studio'],
      keywords: ['animation', 'kyoto', 'anthology', 'music', 'family'],
      categories: ['animation', 'family', 'recommended'],
      featured: false,
      trendingScore: 83,
      availabilityStatus: 'coming_soon',
      offlinePermitted: false,
      genres: ['animation', 'family'],
    },
  ];

  const insertedMovies = new Map<string, number>();

  for (const m of movieDefs) {
    await db
      .insert(movies)
      .values({
        title: m.title,
        originalTitle: m.originalTitle,
        slug: m.slug,
        tagline: m.tagline,
        overview: m.overview,
        posterUrl: m.posterUrl,
        backdropUrl: m.backdropUrl,
        posterPalette: m.posterPalette,
        posterMotif: m.posterMotif,
        releaseDate: m.releaseDate,
        releaseYear: m.releaseYear,
        runtimeMinutes: m.runtimeMinutes,
        rating: m.rating,
        maturityRating: m.maturityRating,
        language: m.language,
        country: m.country,
        director: m.director,
        castMembers: JSON.stringify(m.castMembers),
        productionCompanies: JSON.stringify(m.productionCompanies),
        keywords: JSON.stringify(m.keywords),
        categories: JSON.stringify(m.categories),
        featured: m.featured,
        trendingScore: m.trendingScore,
        availabilityStatus: m.availabilityStatus,
        offlinePermitted: m.offlinePermitted,
      })
      .onConflictDoNothing({ target: movies.slug });

    const [row] = await db.select({ id: movies.id }).from(movies).where(sql`${movies.slug} = ${m.slug}`).limit(1);
    if (!row) continue;
    insertedMovies.set(m.slug, row.id);

    for (const gSlug of m.genres) {
      const gId = genreBySlug.get(gSlug);
      if (gId) {
        await db.insert(movieGenres).values({ movieId: row.id, genreId: gId });
      }
    }

    // Attach authorized provider metadata record (no fake stream URLs!)
    const pId = providerBySlug.get(m.country === 'Kenya' || m.country === 'Tanzania' ? 'palplay-originals' : 'pan-african-indie');
    if (pId) {
      const [src] = await db
        .insert(streamingSources)
        .values({
          providerId: pId,
          contentType: 'movie',
          movieId: row.id,
          externalContentId: `PLP-MOV-${row.id.toString().padStart(4, '0')}`,
          manifestUrl: null, // Admin configures verified HTTPS HLS/DASH/MP4 manifest URL
          streamFormat: 'hls',
          supportedResolutions: JSON.stringify(
            m.offlinePermitted ? ['360p', '480p', '720p', '1080p', '4K'] : ['720p', '1080p'],
          ),
          supportedLanguages: JSON.stringify(m.language === 'Swahili' ? ['Swahili', 'English'] : [m.language]),
          subtitlesAvailable: true,
          geoRestrictions: JSON.stringify([]),
          drmRequired: false,
          drmSystem: null,
          offlineDownloadEnabled: m.offlinePermitted,
          availabilityStatus: m.availabilityStatus === 'available' ? 'licensing_pending' : 'coming_soon',
          priorityOrder: 1,
        })
        .returning({ id: streamingSources.id });

      if (src && m.offlinePermitted) {
        await db.insert(downloadPermissions).values({
          sourceId: src.id,
          allowedQualities: JSON.stringify(['360p', '480p', '720p', '1080p']),
          maxDevices: 3,
          licenseDurationDays: 30,
          requiresDrmLicense: false,
          offlinePlaybackWindowHours: 72,
        });
      }

      await db.insert(subtitles).values([
        {
          contentType: 'movie',
          movieId: row.id,
          languageCode: 'en',
          languageLabel: 'English',
          trackUrl: '',
          isDefault: true,
        },
        {
          contentType: 'movie',
          movieId: row.id,
          languageCode: 'sw',
          languageLabel: 'Swahili',
          trackUrl: '',
          isDefault: false,
        },
      ]);
    }
  }

  // 6. Television Shows with Seasons & Episodes
  const showDefs = [
    {
      title: 'Signal Zero',
      originalTitle: 'Signal Zero',
      slug: 'signal-zero',
      tagline: 'Every tower keeps its own record.',
      overview:
        'A telecommunications analyst stationed across East Africa’s fiber corridor uncovers synchronized midnight drops affecting municipal grids from Mombasa to Kampala.',
      posterUrl: '/src/assets/images/poster_orbital_relay_1798297419282.jpg',
      backdropUrl: '/src/assets/images/hero_rift_horizon_1798297420710.jpg',
      posterPalette: '#0B1120|#1E1B4B|#3B82F6',
      posterMotif: 'signal',
      releaseDate: '2026-08-01',
      releaseYear: 2026,
      rating: 8.8,
      maturityRating: 'TV-14',
      language: 'English',
      country: 'Kenya',
      director: 'Esther Wainaina',
      castMembers: ['Ian Odhiambo', 'Maya Kariuki', 'Tariq Hassan'],
      productionCompanies: ['PALPLAY Originals'],
      keywords: ['cyber', 'mystery', 'fiber', 'grid', 'thriller'],
      categories: ['popular-tv', 'trending-movies', 'recommended', 'sci-fi', 'african-cinema'],
      featured: true,
      trendingScore: 96,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['sci-fi', 'thriller', 'african-cinema'],
      seasons: [
        {
          seasonNumber: 1,
          title: 'Season 1: Blackout Protocol',
          overview: 'Six episodes tracing the origins of an unauthorized optical relay.',
          airDate: '2026-08-01',
          episodes: [
            {
              episodeNumber: 1,
              title: 'Packet Loss',
              overview: 'When three coastal landing stations blink off for exactly nineteen seconds, analyst Lila Njoroge flags an anomaly everyone else blames on weather.',
              runtimeMinutes: 48,
              airDate: '2026-08-01',
              introStartSec: 15,
              introEndSec: 55,
            },
            {
              episodeNumber: 2,
              title: 'Cold Fiber',
              overview: 'A maintenance audit outside Voi turns up an uncataloged repeater spliced directly into a retired rail line.',
              runtimeMinutes: 51,
              airDate: '2026-08-08',
              introStartSec: 12,
              introEndSec: 52,
            },
            {
              episodeNumber: 3,
              title: 'Substation Four',
              overview: 'Lila travels upcountry during a regional outage to confront the former chief engineer who signed the schematics.',
              runtimeMinutes: 46,
              airDate: '2026-08-15',
              introStartSec: 10,
              introEndSec: 48,
            },
          ],
        },
        {
          seasonNumber: 2,
          title: 'Season 2: Horizon Drift',
          overview: 'The relay expands beyond terrestrial cables into low-orbit telemetry.',
          airDate: '2026-11-10',
          episodes: [
            {
              episodeNumber: 1,
              title: 'Ground Truth',
              overview: 'An observatory dish in Naivasha intercepts a mirrored calibration beacon using Season 1’s cipher.',
              runtimeMinutes: 52,
              airDate: '2026-11-10',
              introStartSec: 14,
              introEndSec: 54,
            },
          ],
        },
      ],
    },
    {
      title: 'The Courtyard',
      originalTitle: 'The Courtyard',
      slug: 'the-courtyard',
      tagline: 'Six apartments. One shared generator.',
      overview:
        'A sharp, warm ensemble comedy-drama centered around residents of a historic Nairobi apartment block navigating startups, family expectations, and relentless rooftop debates.',
      posterUrl: '/src/assets/images/poster_coastal_rhythm_1798297421099.jpg',
      backdropUrl: '/src/assets/images/poster_coastal_rhythm_1798297421099.jpg',
      posterPalette: '#161321|#2E1065|#7C3AED',
      posterMotif: 'grid',
      releaseDate: '2026-02-20',
      releaseYear: 2026,
      rating: 8.3,
      maturityRating: 'TV-PG',
      language: 'English',
      country: 'Kenya',
      director: 'Grace Mutiso',
      castMembers: ['Faith Kamau', 'Kevin Otieno', 'Sonia Njeri'],
      productionCompanies: ['Kilimani Media House'],
      keywords: ['comedy', 'apartments', 'ensemble', 'friendship'],
      categories: ['popular-tv', 'comedy', 'drama', 'african-cinema', 'recently-added'],
      featured: false,
      trendingScore: 87,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['comedy', 'drama', 'african-cinema'],
      seasons: [
        {
          seasonNumber: 1,
          title: 'Season 1',
          overview: 'Ten half-hour stories inside Block B.',
          airDate: '2026-02-20',
          episodes: [
            {
              episodeNumber: 1,
              title: 'The Backup Plan',
              overview: 'When the inverter fails before a live podcast launch, every tenant negotiates for one extension cord.',
              runtimeMinutes: 32,
              airDate: '2026-02-20',
              introStartSec: 8,
              introEndSec: 36,
            },
            {
              episodeNumber: 2,
              title: 'Parking Space 4B',
              overview: 'A polite note on a windshield sparks a week-long mediation led by the caretaker.',
              runtimeMinutes: 29,
              airDate: '2026-02-27',
              introStartSec: 8,
              introEndSec: 36,
            },
          ],
        },
      ],
    },
    {
      title: 'Great Migrations: Field Notes',
      originalTitle: 'Great Migrations: Field Notes',
      slug: 'great-migrations-field-notes',
      tagline: 'Seasons measured in hoofprints and rainfall.',
      overview:
        'A documentary series embedded with hydrologists, aerial surveyors, and community conservancies mapping wildlife corridors across East and Southern Africa.',
      posterUrl: '/src/assets/images/poster_serengeti_echoes_1798297419047.jpg',
      backdropUrl: '/src/assets/images/poster_serengeti_echoes_1798297419047.jpg',
      posterPalette: '#0D1321|#1E293B|#10B981',
      posterMotif: 'topo',
      releaseDate: '2025-12-01',
      releaseYear: 2025,
      rating: 8.7,
      maturityRating: 'TV-G',
      language: 'English',
      country: 'Botswana',
      director: 'Thandiwe Ndlovu',
      castMembers: ['Dr. Kofi Mensah', 'Rudo Moyo'],
      productionCompanies: ['Delta Natural History'],
      keywords: ['documentary', 'wildlife', 'hydrology', 'africa'],
      categories: ['popular-tv', 'documentary', 'family', 'african-cinema'],
      featured: false,
      trendingScore: 85,
      availabilityStatus: 'coming_soon',
      offlinePermitted: true,
      genres: ['documentary', 'family', 'african-cinema'],
      seasons: [
        {
          seasonNumber: 1,
          title: 'Season 1: Waterlines',
          overview: 'How seasonal rivers reshape the largest overland journeys on Earth.',
          airDate: '2025-12-01',
          episodes: [
            {
              episodeNumber: 1,
              title: 'First Thunder',
              overview: 'Tracking the exact atmospheric pressure shift that sets herds in motion south of the Mara.',
              runtimeMinutes: 54,
              airDate: '2025-12-01',
              introStartSec: 15,
              introEndSec: 50,
            },
          ],
        },
      ],
    },
    {
      title: 'Kalahari Skies',
      originalTitle: 'Kalahari Skies',
      slug: 'kalahari-skies',
      tagline: 'Every shadow hides a doorway to adventure.',
      overview:
        'An animated kids and family series following two young stargazers and their clever desert fox as they solve sky-map puzzles across southern dunes.',
      posterUrl: null,
      backdropUrl: null,
      posterPalette: '#0F172A|#312E81|#60A5FA',
      posterMotif: 'constellation',
      releaseDate: '2026-04-12',
      releaseYear: 2026,
      rating: 8.5,
      maturityRating: 'TV-Y',
      language: 'English',
      country: 'Namibia',
      director: 'Lukas Shikongo',
      castMembers: ['Nali Amupadhi', 'Tobi Jacobs'],
      productionCompanies: ['Namib Animation Guild'],
      keywords: ['animation', 'kids', 'astronomy', 'adventure'],
      categories: ['popular-tv', 'animation', 'family', 'recently-added'],
      featured: false,
      trendingScore: 82,
      availabilityStatus: 'available',
      offlinePermitted: true,
      genres: ['animation', 'family'],
      seasons: [
        {
          seasonNumber: 1,
          title: 'Season 1: Star Compass',
          overview: 'First five journeys through the desert night sky.',
          airDate: '2026-04-12',
          episodes: [
            {
              episodeNumber: 1,
              title: 'The Falling Lantern',
              overview: 'A strange metallic compass drifts down into the dunes, pointing north at dusk.',
              runtimeMinutes: 24,
              airDate: '2026-04-12',
              introStartSec: 5,
              introEndSec: 28,
            },
          ],
        },
      ],
    },
  ];

  const defaultProviderId = providerBySlug.get('palplay-originals');

  for (const s of showDefs) {
    await db
      .insert(televisionShows)
      .values({
        title: s.title,
        originalTitle: s.originalTitle,
        slug: s.slug,
        tagline: s.tagline,
        overview: s.overview,
        posterUrl: s.posterUrl,
        backdropUrl: s.backdropUrl,
        posterPalette: s.posterPalette,
        posterMotif: s.posterMotif,
        releaseDate: s.releaseDate,
        releaseYear: s.releaseYear,
        rating: s.rating,
        maturityRating: s.maturityRating,
        language: s.language,
        country: s.country,
        director: s.director,
        castMembers: JSON.stringify(s.castMembers),
        productionCompanies: JSON.stringify(s.productionCompanies),
        keywords: JSON.stringify(s.keywords),
        categories: JSON.stringify(s.categories),
        featured: s.featured,
        trendingScore: s.trendingScore,
        availabilityStatus: s.availabilityStatus,
        offlinePermitted: s.offlinePermitted,
      })
      .onConflictDoNothing({ target: televisionShows.slug });

    const [showRow] = await db
      .select({ id: televisionShows.id })
      .from(televisionShows)
      .where(sql`${televisionShows.slug} = ${s.slug}`)
      .limit(1);
    if (!showRow) continue;

    for (const gSlug of s.genres) {
      const gId = genreBySlug.get(gSlug);
      if (gId) {
        await db.insert(movieGenres).values({ showId: showRow.id, genreId: gId });
      }
    }

    for (const sn of s.seasons) {
      const [seasonRow] = await db
        .insert(seasons)
        .values({
          showId: showRow.id,
          seasonNumber: sn.seasonNumber,
          title: sn.title,
          overview: sn.overview,
          posterUrl: s.posterUrl,
          airDate: sn.airDate,
        })
        .returning({ id: seasons.id });

      for (const ep of sn.episodes) {
        const [epRow] = await db
          .insert(episodes)
          .values({
            seasonId: seasonRow.id,
            episodeNumber: ep.episodeNumber,
            title: ep.title,
            overview: ep.overview,
            stillUrl: s.backdropUrl ?? s.posterUrl,
            runtimeMinutes: ep.runtimeMinutes,
            airDate: ep.airDate,
            introStartSec: ep.introStartSec,
            introEndSec: ep.introEndSec,
          })
          .returning({ id: episodes.id });

        if (defaultProviderId) {
          await db.insert(streamingSources).values({
            providerId: defaultProviderId,
            contentType: 'tv',
            episodeId: epRow.id,
            externalContentId: `PLP-EP-${epRow.id.toString().padStart(4, '0')}`,
            manifestUrl: null,
            streamFormat: 'hls',
            supportedResolutions: JSON.stringify(['360p', '480p', '720p', '1080p']),
            supportedLanguages: JSON.stringify([s.language]),
            subtitlesAvailable: true,
            geoRestrictions: JSON.stringify([]),
            drmRequired: false,
            offlineDownloadEnabled: s.offlinePermitted,
            availabilityStatus: s.availabilityStatus === 'available' ? 'licensing_pending' : 'coming_soon',
            priorityOrder: 1,
          });
        }
      }
    }
  }

  return { seeded: true, message: `Seeded ${movieDefs.length} movies and ${showDefs.length} TV shows.` };
}
