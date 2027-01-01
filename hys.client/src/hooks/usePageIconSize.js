import { useContext } from 'react';
import PageIconSizeContext from '../components/PageIconSizeContext';
import { DEFAULT_PAGE_ICON_SIZES } from '../data/pageIconSizes';

export default function usePageIconSize(pageId) {
    const sizes = useContext(PageIconSizeContext);
    return sizes[pageId] ?? DEFAULT_PAGE_ICON_SIZES[pageId] ?? { widthCm: 1, heightCm: 1 };
}
