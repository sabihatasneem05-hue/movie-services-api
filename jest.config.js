"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const config = {
    preset: 'ts-jest',
    testEnvironment: 'node',
    roots: ['<rootDir>/movies_api/tests'],
    moduleFileExtensions: ['ts', 'tsx', 'js', 'json'],
    clearMocks: true,
    coveragePathIgnorePatterns: ['/node_modules/', '/dist/'],
    collectCoverageFrom: ['movies_api/**/*.ts', '!movies_api/db/**'],
};
exports.default = config;
