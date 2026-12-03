import { Conversation, Message, Summary } from '../types';
import { requestCloudFallbackConsent } from './privacySettings';

interface ApiChatMessage {
  id: string;
  role: Message['role'];
  content: string;
  createdAt?: string;
  metadata?: Message['metadata'];
}

// API service with Chrome Built-in AI integration
class ApiService {
  private baseUrl = (import.meta.env.VITE_API_URL || 'http://localhost:3001') + '/api';
  private demoMode = import.meta.env.VITE_DEMO_MODE === 'true';

  private shouldUseMock(error: unknown): boolean {
    return this.demoMode && error instanceof Error && error.message === 'API_FALLBACK';
  }

  private getToken() {
    return localStorage.getItem('token') || localStorage.getItem('guestToken');
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;

    const token = this.getToken();
    const headers = {
      'Content-Type': 'application/json',
      ...(token && { 'Authorization': `Bearer ${token}` }),
      ...options.headers,
    };

    try {
      const response = await fetch(url, {
        ...options,
        headers,
      });

      if (!response.ok) {
        // If backend is not available, throw fallback error
        if (response.status >= 500) {
          throw new Error('API_FALLBACK');
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return await response.json();
    } catch (error) {
      // Network errors or CORS issues indicate backend unavailable
      if (error instanceof TypeError || (error instanceof Error && error.name === 'NetworkError')) {
        throw new Error('API_FALLBACK');
      }
      throw error;
    }
  }

  // Conversations
  async getConversations(): Promise<any> {
    try {
      return await this.request('/conversations');
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockApi } = await import('../lib/mockApi');
        return await mockApi.getConversations();
      }
      throw error;
    }
  }

  async getConversation(id: string): Promise<any> {
    try {
      return await this.request(`/conversations/${id}`);
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockApi } = await import('../lib/mockApi');
        return await mockApi.getConversation(id);
      }
      throw error;
    }
  }

  async getMessages(conversationId: string): Promise<any> {
    try {
      return await this.request(`/conversations/${conversationId}/messages`);
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockApi } = await import('../lib/mockApi');
        const mockResult = await mockApi.getConversation(conversationId);
        return mockResult.data.messages;
      }
      throw error;
    }
  }

  async startConversation(data: { useMemory: boolean; title: string }): Promise<{ data: { conversation: Conversation } }> {
    try {
      return await this.request('/conversations/start', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockApi } = await import('../lib/mockApi');
        return await mockApi.createConversation(data);
      }
      throw error;
    }
  }

  async sendMessage(conversationId: string, content: string): Promise<{ data: { userMessage: Message; assistantMessage?: Message } }> {
    const { messageStorage } = await import('./conversationStorage');
    const result = await messageStorage.addMessage(conversationId, content);
    if (!result) throw new Error('The message was not saved.');
    return { data: result };
  }

  // Sub-chats
  async createSubChat(data: { conversationId: string; parentMessageId: string; contextMessage: string; title?: string }): Promise<{ data: { id: string } }> {
    return this.request('/subchats', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  async sendSubChatMessage(subChatId: string, content: string): Promise<{ data: { userMessage: ApiChatMessage; assistantMessage: ApiChatMessage | null } }> {
    if (!requestCloudFallbackConsent()) {
      throw new Error('Cloud AI fallback was not approved. Your message was not sent.');
    }
    return this.request(`/subchats/${subChatId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, role: 'user' }),
    });
  }

  async mergeSubChat(subChatId: string): Promise<{ data: { summary: { summary: string; fullSummary?: string; keywords?: string[]; actions?: string[]; artifacts?: string[] }; injectedMessage: { id: string; content?: string } } }> {
    // The backend owns persistence and merge status. Keeping the operation
    // server-side prevents a local-only summary from looking like a saved merge.
    if (!requestCloudFallbackConsent()) {
      throw new Error('Cloud AI fallback was not approved. The branch was not merged.');
    }
    return this.request(`/subchats/${subChatId}/merge`, {
      method: 'POST',
    });
  }

  // Memory
  async listMemories(): Promise<{ data: Summary[] }> {
    return this.request('/memory/list');
  }

  async retrieveMemories(query: string): Promise<{ data: Summary[] }> {
    return this.request('/memory/retrieve', {
      method: 'POST',
      body: JSON.stringify({ query }),
    });
  }

  // Authentication
  async register(email: string, password: string, name?: string): Promise<{ success: boolean; data: { token: string; user: any } }> {
    try {
      return await this.request('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, name }),
      });
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockAuth } = await import('../lib/mockApi');
        return await mockAuth.register(email, password, name);
      }
      throw error;
    }
  }

  async login(email: string, password: string): Promise<{ success: boolean; data: { token: string; user: any } }> {
    try {
      return await this.request('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockAuth } = await import('../lib/mockApi');
        return await mockAuth.login(email, password);
      }
      throw error;
    }
  }

  async createGuestToken(): Promise<{ success: boolean; data: { token: string; user: any } }> {
    try {
      return await this.request('/auth/guest', {
        method: 'POST',
      });
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockAuth } = await import('../lib/mockApi');
        return await mockAuth.createGuestToken();
      }
      throw error;
    }
  }

  async getCurrentUser(): Promise<{ success: boolean; data: any }> {
    try {
      return await this.request('/auth/me');
    } catch (error) {
      if (this.shouldUseMock(error)) {
        const { mockAuth } = await import('../lib/mockApi');
        return await mockAuth.getCurrentUser();
      }
      throw error;
    }
  }

  async logout(): Promise<{ success: boolean }> {
    try {
      return await this.request('/auth/logout', {
        method: 'POST',
      });
    } catch (error) {
      if (this.shouldUseMock(error)) {
        // For mock API, just return success
        return { success: true };
      }
      throw error;
    }
  }

  // AI Search
  async searchQuery(query: string): Promise<{ response: string; query: string; timestamp: string }> {
    try {
      if (!requestCloudFallbackConsent()) {
        throw new Error('Cloud AI fallback was not approved. Your query was not sent.');
      }
      // Ensure we have a token for the search request
      let token = this.getToken();

      // If no token, try to get a guest token
      if (!token) {
        const guestResponse = await this.createGuestToken();
        token = guestResponse.data.token;
        localStorage.setItem('guestToken', token);
      }

      return await this.request('/ai/search', {
        method: 'POST',
        body: JSON.stringify({ query }),
      });
    } catch (error) {
      if (this.shouldUseMock(error)) {
        // Fallback to mock response
        return {
          response: `This is a mock response to your query: "${query}". The backend AI service is not available, but in a real implementation, this would provide intelligent answers using Gemini AI.`,
          query,
          timestamp: new Date().toISOString()
        };
      }
      throw error;
    }
  }
}

export const apiService = new ApiService();
