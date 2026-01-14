
export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MessagePart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface Message {
  role: 'user' | 'assistant';
  text: string;
  timestamp: Date;
  parts?: MessagePart[];
  grounding?: GroundingSource[];
  attachment?: {
    type: 'image' | 'video';
    url?: string;
    isGenerating?: boolean;
    statusText?: string;
    id: string;
  };
}

export type VoiceName = 'Aaradhya' | 'Ishani' | 'Rhea' | 'Vihaan' | 'Advait' | 'Kabir';
export type PersonaMode = 'LOGIC' | 'SAVAGE' | 'VISION';

export interface ActionLog {
  id: string;
  action: string;
  detail: string;
  timestamp: Date;
}

export interface CreditLogEntry {
  id: string;
  type: 'SPENT' | 'ADDED';
  amount: number;
  description: string;
  timestamp: Date;
}

export enum AssistantState {
  IDLE = 'IDLE',
  LISTENING = 'LISTENING',
  THINKING = 'THINKING',
  SPEAKING = 'SPEAKING',
  ERROR = 'ERROR'
}
