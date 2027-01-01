import { createContext } from 'react';
import { DEFAULT_PAGE_ICON_SIZES } from '../data/pageIconSizes';

const PageIconSizeContext = createContext(DEFAULT_PAGE_ICON_SIZES);

export default PageIconSizeContext;
