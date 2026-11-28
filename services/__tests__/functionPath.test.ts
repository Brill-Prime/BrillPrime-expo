import { getFunctionPathSegments } from '../../supabase/functions/_shared/function-path';

describe('getFunctionPathSegments', () => {
  it('strips the function name from the full Supabase gateway URL', () => {
    const request = new Request('https://example.supabase.co/functions/v1/catalog/merchants');

    expect(getFunctionPathSegments(request, 'catalog')).toEqual(['merchants']);
  });

  it('keeps the route when the runtime has already removed the function prefix', () => {
    const request = new Request('https://example.supabase.co/merchants');

    expect(getFunctionPathSegments(request, 'catalog')).toEqual(['merchants']);
  });
});
