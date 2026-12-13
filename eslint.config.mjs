import eslintPluginAstro from 'eslint-plugin-astro';
import tsParser from '@typescript-eslint/parser';
import globals from 'globals';
import path from 'node:path';

// Resolve both relative and ~/ imports before comparing ownership.
const src = path.resolve('src');
const boundaries = {
  create(context) {
    const file = context.physicalFilename;
    const [layer, feature] = path.relative(src, file).split(path.sep);
    function check(node) {
      const specifier = node.source?.value;
      if (typeof specifier !== 'string') return;
      let target;
      if (specifier.startsWith('~/')) target = path.resolve(src, specifier.slice(2));
      else if (specifier.startsWith('.')) target = path.resolve(path.dirname(file), specifier);
      else return;

      const [destination, owner] = path.relative(src, target).split(path.sep);
      if (destination === '..' || destination === 'shared' || destination === 'types') return;
      if (destination === layer && (layer !== 'features' || feature === owner)) return;
      context.report({ node: node.source, message: `Invalid ${layer} dependency: ${specifier}. Compose layers in pages/.` });
    }
    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
    };
  },
};

export default [
  // Base configuration for all files
  {
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: true,
    },
  },

  // Astro recommended configurations
  ...eslintPluginAstro.configs.recommended,
  ...eslintPluginAstro.configs['jsx-a11y-recommended'],

  {
    files: ['src/{app,features,shared}/**/*.{astro,ts,js}'],
    plugins: { site: { rules: { boundaries } } },
    rules: { 'site/boundaries': 'error' },
  },

  // TypeScript source files
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: tsParser,
    },
  },

  // Custom rules
  {
    rules: {
      // Astro specific
      'astro/no-unused-css-selector': 'warn',
      'astro/no-unused-define-vars-in-style': 'error',
      'astro/prefer-class-list-directive': 'warn',
      'astro/prefer-object-class-list': 'warn',
      'astro/prefer-split-class-list': 'warn',
      'astro/valid-compile': 'error',

      // General JavaScript
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'prefer-const': 'error',
      'no-var': 'error',
      'eqeqeq': ['error', 'always'],
      'curly': ['error', 'multi-line'],
    },
  },

  // TypeScript declaration files - relax unused vars rule
  {
    files: ['**/*.d.ts'],
    rules: {
      'no-unused-vars': 'off',
    },
  },

  // Ignore patterns
  {
    ignores: [
      'dist/**',
      '.astro/**',
      'node_modules/**',
      '*.min.js',
      '*.min.css',
    ],
  },
];
