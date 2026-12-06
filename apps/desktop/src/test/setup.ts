import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import 'temporal-polyfill/global';
import { afterEach } from 'vitest';

afterEach(cleanup);
