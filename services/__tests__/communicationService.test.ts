import { supabase } from '../../config/supabase';
import { communicationService } from '../communicationService';

jest.mock('../../config/supabase', () => ({
  supabase: {
    from: jest.fn(),
    storage: {
      from: jest.fn(),
    },
  },
}));

jest.mock('../authService', () => ({
  authService: {},
}));

const mockSupabase = supabase as jest.Mocked<typeof supabase>;

describe('CommunicationService private attachments', () => {
  const messageQuery = {
    select: jest.fn(),
    eq: jest.fn(),
    order: jest.fn(),
    range: jest.fn(),
  };
  const createSignedUrl = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    messageQuery.select.mockReturnValue(messageQuery);
    messageQuery.eq.mockReturnValue(messageQuery);
    messageQuery.order.mockReturnValue(messageQuery);
    mockSupabase.from.mockReturnValue(messageQuery as never);
    mockSupabase.storage.from.mockReturnValue({ createSignedUrl } as never);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('resolves an attachment path only for its conversation', async () => {
    const path = 'chat-attachments/conversation-1/image.jpg';
    messageQuery.range.mockResolvedValue({
      data: [{
        id: 'message-1',
        conversation_id: 'conversation-1',
        sender_id: 'user-1',
        message: 'Photo',
        message_type: 'image',
        read: false,
        created_at: '2026-01-01T00:00:00.000Z',
        attachments: [{ id: 'attachment-1', uri: path, type: 'image' }],
      }],
      error: null,
    });
    createSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://storage.example/signed-image' },
      error: null,
    });

    const result = await communicationService.getMessages('conversation-1');

    expect(result.success).toBe(true);
    expect(result.data?.[0].attachments?.[0].uri).toBe('https://storage.example/signed-image');
    expect(createSignedUrl).toHaveBeenCalledWith(path, 3600);
  });

  it('rejects an attachment path that belongs to another conversation', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    messageQuery.range.mockResolvedValue({
      data: [{
        id: 'message-1',
        conversation_id: 'conversation-1',
        sender_id: 'user-1',
        message: 'Photo',
        message_type: 'image',
        read: false,
        created_at: '2026-01-01T00:00:00.000Z',
        attachments: [{
          id: 'attachment-1',
          uri: 'chat-attachments/conversation-2/image.jpg',
          type: 'image',
        }],
      }],
      error: null,
    });

    const result = await communicationService.getMessages('conversation-1');

    expect(result.success).toBe(false);
    expect(result.error).toBe('Attachment does not belong to this conversation');
    expect(createSignedUrl).not.toHaveBeenCalled();
  });
});
