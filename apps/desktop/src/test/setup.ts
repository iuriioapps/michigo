import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

import '../index.css';

afterEach(() => {
    cleanup();
    // Every test file shares one origin in the browser, so stored state would leak between them.
    localStorage.clear();
});
