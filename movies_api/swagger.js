"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const swaggerDocument = {
    openapi: '3.0.3',
    info: {
        title: 'Movie Service API',
        version: '1.0.0',
        description: 'API providing movie listings, details, genres, and ratings using bundled SQLite datasets and external Rotten Tomatoes data.',
    },
    servers: [
        {
            url: 'http://localhost:3000',
            description: 'Local development server',
        },
    ],
    tags: [
        { name: 'Utility', description: 'Utility endpoints' },
        { name: 'Genres', description: 'Movie genres' },
        { name: 'Ratings', description: 'Community movie ratings' },
        { name: 'Movies', description: 'Movie catalog operations' },
    ],
    components: {
        schemas: {
            ErrorResponse: {
                type: 'object',
                properties: {
                    code: {
                        type: 'string',
                        enum: [
                            'INVALID_PAGE_FORMAT',
                            'INVALID_PAGE_VALUE',
                            'INVALID_YEAR',
                            'GENRE_REQUIRED',
                            'MOVIE_NOT_FOUND',
                            'INVALID_MOVIE_ID',
                            'RATINGS_QUERY_FAILED',
                            'RATINGS_NOT_FOUND',
                            'GENRES_QUERY_FAILED',
                            'INTERNAL_SERVER_ERROR',
                        ],
                        description: 'Application-specific error code',
                    },
                    message: { type: 'string', description: 'Human readable error message' },
                    requestId: { type: 'string', nullable: true, description: 'Trace identifier for correlating logs' },
                },
                required: ['code', 'message'],
                example: {
                    code: 'INVALID_PAGE_VALUE',
                    message: 'Invalid page parameter',
                    requestId: '0f3a9d12-1111-4af6-9a67-4c15b2c42c00',
                },
            },
            Genre: {
                type: 'object',
                properties: {
                    id: { type: 'integer', nullable: true },
                    name: { type: 'string' },
                },
                required: ['name'],
            },
            Pagination: {
                type: 'object',
                properties: {
                    page: { type: 'integer', example: 1 },
                    pageSize: { type: 'integer', example: 50 },
                    total: { type: 'integer', example: 100 },
                    totalPages: { type: 'integer', example: 2 },
                    hasNextPage: { type: 'boolean' },
                    hasPreviousPage: { type: 'boolean' },
                },
                required: ['page', 'pageSize', 'total', 'totalPages', 'hasNextPage', 'hasPreviousPage'],
            },
            RatingDetail: {
                type: 'object',
                properties: {
                    source: { type: 'string' },
                    value: {
                        description: 'Score value. Community ratings use numbers; Rotten Tomatoes returns percentages as strings.',
                        oneOf: [
                            { type: 'number', format: 'float' },
                            { type: 'string' },
                        ],
                        nullable: true,
                    },
                    note: { type: 'string', nullable: true },
                },
                required: ['source', 'value'],
            },
            MovieSummary: {
                type: 'object',
                properties: {
                    imdbId: { type: 'string' },
                    title: { type: 'string' },
                    genres: { type: 'array', items: { type: 'string' } },
                    releaseDate: { type: 'string', format: 'date', nullable: true },
                    budget: { type: 'string', nullable: true, description: 'Budget formatted in USD' },
                },
                required: ['imdbId', 'title', 'genres'],
            },
            MovieDetails: {
                type: 'object',
                allOf: [
                    { $ref: '#/components/schemas/MovieSummary' },
                    {
                        type: 'object',
                        properties: {
                            description: { type: 'string', nullable: true },
                            runtime: { type: 'integer', nullable: true, description: 'Runtime in minutes' },
                            originalLanguage: { type: 'string', nullable: true },
                            productionCompanies: {
                                type: 'array',
                                items: { type: 'string' },
                            },
                            averageRating: { type: 'number', format: 'float', nullable: true },
                            ratings: {
                                type: 'array',
                                items: { $ref: '#/components/schemas/RatingDetail' },
                            },
                            ratingsBySource: {
                                type: 'object',
                                additionalProperties: { $ref: '#/components/schemas/RatingDetail' },
                                description: 'Convenience map keyed by rating source names.',
                            },
                        },
                        required: ['productionCompanies', 'ratings', 'ratingsBySource'],
                    },
                ],
            },
            MovieCollection: {
                type: 'object',
                properties: {
                    pagination: { $ref: '#/components/schemas/Pagination' },
                    data: {
                        type: 'array',
                        items: { $ref: '#/components/schemas/MovieSummary' },
                    },
                },
                required: ['pagination', 'data'],
            },
            RatingSummary: {
                type: 'object',
                properties: {
                    movieId: { type: 'integer' },
                    averageRating: { type: 'number', format: 'float' },
                    ratingsCount: { type: 'integer' },
                },
                required: ['movieId', 'averageRating', 'ratingsCount'],
            },
        },
        parameters: {
            PageQuery: {
                in: 'query',
                name: 'page',
                schema: { type: 'integer', minimum: 1, default: 1 },
                description: '1-based page index (50 results per page)',
            },
            SortQuery: {
                in: 'query',
                name: 'sort',
                schema: { type: 'string', enum: ['asc', 'desc'], default: 'asc' },
                description: 'Sort release date ascending (default) or descending',
            },
        },
        headers: {
            RequestId: {
                description: 'Unique identifier echoed for every response to aid log correlation',
                schema: { type: 'string', format: 'uuid' },
            },
        },
        responses: {
            NotFound: {
                description: 'Resource not found',
                content: {
                    'application/json': {
                        schema: { $ref: '#/components/schemas/ErrorResponse' },
                        examples: {
                            movieMissing: {
                                summary: 'Movie ID not present in catalog',
                                value: {
                                    code: 'MOVIE_NOT_FOUND',
                                    message: 'Movie not found',
                                    requestId: '4f8e1da5-7d81-4f28-9d0d-3ff52d2a1186',
                                },
                            },
                            ratingsMissing: {
                                summary: 'Ratings unavailable for provided movieId',
                                value: {
                                    code: 'RATINGS_NOT_FOUND',
                                    message: 'No ratings found',
                                    requestId: 'c1f5b3f0-93a7-4a0b-8a07-90a639739c6f',
                                },
                            },
                        },
                    },
                },
                headers: {
                    'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                },
            },
            BadRequest: {
                description: 'Invalid input supplied',
                content: {
                    'application/json': {
                        schema: { $ref: '#/components/schemas/ErrorResponse' },
                        examples: {
                            invalidPage: {
                                summary: 'Page query parameter rejected',
                                value: {
                                    code: 'INVALID_PAGE_VALUE',
                                    message: 'Invalid page parameter',
                                    requestId: 'c6e7816c-e86d-4c80-9f59-7e014ba56c5c',
                                },
                            },
                            genreRequired: {
                                summary: 'Genre path parameter missing',
                                value: {
                                    code: 'GENRE_REQUIRED',
                                    message: 'Genre is required',
                                    requestId: 'af24f7a4-251e-4657-9817-1e7ca409f0a4',
                                },
                            },
                            invalidMovieId: {
                                summary: 'movieId must be a number',
                                value: {
                                    code: 'INVALID_MOVIE_ID',
                                    message: 'movieId must be a number',
                                    requestId: 'e42d36e2-7abf-4409-9d6e-b892b75f1949',
                                },
                            },
                        },
                    },
                },
                headers: {
                    'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                },
            },
            ServerError: {
                description: 'Unexpected server error',
                content: {
                    'application/json': {
                        schema: { $ref: '#/components/schemas/ErrorResponse' },
                        examples: {
                            genresQuery: {
                                summary: 'SQLite read failure for genres',
                                value: {
                                    code: 'GENRES_QUERY_FAILED',
                                    message: 'Failed to load genres',
                                    requestId: 'ad2f5eb0-64f9-4b1d-8bd0-f10fb5a07d12',
                                },
                            },
                            ratingsQuery: {
                                summary: 'Ratings database inaccessible',
                                value: {
                                    code: 'RATINGS_QUERY_FAILED',
                                    message: 'Failed to load ratings',
                                    requestId: '5e19b0bd-4775-4308-b76f-527c73a2b5f0',
                                },
                            },
                            unexpected: {
                                summary: 'Generic unhandled exception',
                                value: {
                                    code: 'INTERNAL_SERVER_ERROR',
                                    message: 'Unexpected server error',
                                    requestId: '9cfa0e70-4b22-4d22-9bbd-7d8be62b3f2a',
                                },
                            },
                        },
                    },
                },
                headers: {
                    'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                },
            },
        },
    },
    paths: {
        '/': {
            get: {
                tags: ['Utility'],
                summary: 'API greeting',
                description: 'Returns a lightweight greeting so callers can verify the service without hitting data stores.',
                operationId: 'getWelcomeMessage',
                responses: {
                    200: {
                        description: 'Welcome message',
                        content: {
                            'text/plain': {
                                schema: { type: 'string' },
                                example: 'Welcome to the movie API!',
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/heartbeat': {
            get: {
                tags: ['Utility'],
                summary: 'Health check endpoint',
                description: 'Provides a simple liveness probe for load balancers and smoke tests.',
                operationId: 'getHeartbeat',
                responses: {
                    200: {
                        description: 'Heartbeat confirmation',
                        content: {
                            'text/plain': {
                                schema: { type: 'string' },
                                example: 'Have fun with the project!',
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/genres': {
            get: {
                tags: ['Genres'],
                summary: 'List genres present in the catalog',
                description: 'Aggregates distinct genres from the movie dataset. Each entry mirrors the stored `genres` JSON structure and may omit `id` when unavailable.',
                operationId: 'listGenres',
                responses: {
                    200: {
                        description: 'Distinct list of genres',
                        content: {
                            'application/json': {
                                schema: {
                                    type: 'array',
                                    items: { $ref: '#/components/schemas/Genre' },
                                },
                                examples: {
                                    default: {
                                        summary: 'Alphabetical genre listing',
                                        value: [
                                            { id: 18, name: 'Drama' },
                                            { id: 28, name: 'Action' },
                                            { id: null, name: 'Science Fiction' },
                                        ],
                                    },
                                },
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/ratings/{movieId}': {
            get: {
                tags: ['Ratings'],
                summary: 'Get community rating summary for a movie',
                description: 'Computes the average rating and vote count for a movie using the bundled `ratings.db` snapshot.',
                operationId: 'getRatingSummary',
                parameters: [
                    {
                        in: 'path',
                        name: 'movieId',
                        schema: { type: 'integer' },
                        required: true,
                        description: 'Internal movie identifier',
                        example: 1,
                    },
                ],
                responses: {
                    200: {
                        description: 'Aggregated rating summary',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/RatingSummary' },
                                examples: {
                                    default: {
                                        summary: 'Averaged rating output',
                                        value: {
                                            movieId: 1,
                                            averageRating: 4.5,
                                            ratingsCount: 127,
                                        },
                                    },
                                },
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    400: { $ref: '#/components/responses/BadRequest' },
                    404: { $ref: '#/components/responses/NotFound' },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/movies': {
            get: {
                tags: ['Movies'],
                summary: 'List all movies with pagination',
                description: 'Returns a paginated slice of the catalog ordered alphabetically. Use the `page` query parameter to page through 50 results at a time.',
                operationId: 'listMovies',
                parameters: [{ $ref: '#/components/parameters/PageQuery' }],
                responses: {
                    200: {
                        description: 'Paginated movie collection',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/MovieCollection' },
                                examples: {
                                    default: {
                                        summary: 'First page of catalog',
                                        value: {
                                            pagination: {
                                                page: 1,
                                                pageSize: 50,
                                                total: 200,
                                                totalPages: 4,
                                                hasNextPage: true,
                                                hasPreviousPage: false,
                                            },
                                            data: [
                                                {
                                                    imdbId: 'tt0111161',
                                                    title: 'The Shawshank Redemption',
                                                    genres: ['Drama'],
                                                    releaseDate: '1994-09-23',
                                                    budget: '$25,000,000',
                                                },
                                            ],
                                        },
                                    },
                                },
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    400: { $ref: '#/components/responses/BadRequest' },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/movies/year/{year}': {
            get: {
                tags: ['Movies'],
                summary: 'List movies released in a specific year',
                description: 'Filters the catalog to titles whose `releaseDate` starts with the provided year. Supports paging and chronological direction via the `sort` query parameter.',
                operationId: 'listMoviesByYear',
                parameters: [
                    {
                        in: 'path',
                        name: 'year',
                        required: true,
                        schema: { type: 'string', pattern: '^\\d{4}$' },
                        description: 'Four digit release year',
                        example: '1994',
                    },
                    { $ref: '#/components/parameters/PageQuery' },
                    { $ref: '#/components/parameters/SortQuery' },
                ],
                responses: {
                    200: {
                        description: 'Paginated movie collection',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/MovieCollection' },
                                examples: {
                                    default: {
                                        summary: 'Movies released in 1994',
                                        value: {
                                            pagination: {
                                                page: 1,
                                                pageSize: 50,
                                                total: 45,
                                                totalPages: 1,
                                                hasNextPage: false,
                                                hasPreviousPage: false,
                                            },
                                            data: [
                                                {
                                                    imdbId: 'tt0110912',
                                                    title: 'Pulp Fiction',
                                                    genres: ['Crime', 'Drama'],
                                                    releaseDate: '1994-10-14',
                                                    budget: '$8,000,000',
                                                },
                                            ],
                                        },
                                    },
                                },
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    400: { $ref: '#/components/responses/BadRequest' },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/movies/genre/{genre}': {
            get: {
                tags: ['Movies'],
                summary: 'List movies matching a genre',
                description: 'Performs a case-insensitive contains search across the stored JSON genre array and returns matching titles.',
                operationId: 'listMoviesByGenre',
                parameters: [
                    {
                        in: 'path',
                        name: 'genre',
                        required: true,
                        schema: { type: 'string' },
                        description: 'Genre name (case insensitive)',
                        example: 'drama',
                    },
                    { $ref: '#/components/parameters/PageQuery' },
                ],
                responses: {
                    200: {
                        description: 'Paginated movie collection',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/MovieCollection' },
                                examples: {
                                    default: {
                                        summary: 'Drama titles (page 1)',
                                        value: {
                                            pagination: {
                                                page: 1,
                                                pageSize: 50,
                                                total: 120,
                                                totalPages: 3,
                                                hasNextPage: true,
                                                hasPreviousPage: false,
                                            },
                                            data: [
                                                {
                                                    imdbId: 'tt0109830',
                                                    title: 'Forrest Gump',
                                                    genres: ['Comedy', 'Drama', 'Romance'],
                                                    releaseDate: '1994-07-06',
                                                    budget: '$55,000,000',
                                                },
                                            ],
                                        },
                                    },
                                },
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    400: { $ref: '#/components/responses/BadRequest' },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
        '/movies/{imdbId}': {
            get: {
                tags: ['Movies'],
                summary: 'Get movie details by IMDB identifier',
                description: 'Combines core metadata from `movies.db`, average community feedback, and Rotten Tomatoes enrichment when configured.',
                operationId: 'getMovieDetails',
                parameters: [
                    {
                        in: 'path',
                        name: 'imdbId',
                        required: true,
                        schema: { type: 'string' },
                        description: 'IMDB identifier (e.g., tt0111161)',
                        example: 'tt0111161',
                    },
                ],
                responses: {
                    200: {
                        description: 'Detailed movie information',
                        content: {
                            'application/json': {
                                schema: { $ref: '#/components/schemas/MovieDetails' },
                                examples: {
                                    default: {
                                        summary: 'Detailed response with aggregated ratings',
                                        value: {
                                            imdbId: 'tt0111161',
                                            title: 'The Shawshank Redemption',
                                            genres: ['Drama'],
                                            releaseDate: '1994-09-23',
                                            budget: '$25,000,000',
                                            description: 'Two imprisoned men bond over a number of years, finding solace and eventual redemption through acts of common decency.',
                                            runtime: 142,
                                            originalLanguage: 'en',
                                            productionCompanies: ['Castle Rock Entertainment'],
                                            averageRating: 4.72,
                                            ratings: [
                                                {
                                                    source: 'Community',
                                                    value: 4.72,
                                                    note: 'Average user rating (1-5 scale)',
                                                },
                                                {
                                                    source: 'Rotten Tomatoes',
                                                    value: '91%',
                                                },
                                            ],
                                            ratingsBySource: {
                                                Community: {
                                                    source: 'Community',
                                                    value: 4.72,
                                                    note: 'Average user rating (1-5 scale)',
                                                },
                                                'Rotten Tomatoes': {
                                                    source: 'Rotten Tomatoes',
                                                    value: '91%',
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                        headers: {
                            'X-Request-Id': { $ref: '#/components/headers/RequestId' },
                        },
                    },
                    404: { $ref: '#/components/responses/NotFound' },
                    500: { $ref: '#/components/responses/ServerError' },
                },
            },
        },
    },
};
exports.default = swaggerDocument;
