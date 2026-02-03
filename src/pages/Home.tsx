import { useState, useEffect, useRef } from 'react'
import { callAIAgent } from '@/utils/aiAgent'
import type { NormalizedAgentResponse } from '@/utils/aiAgent'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Send, Bot, User, Loader2, MessageSquare, CheckCircle2 } from 'lucide-react'

// Agent ID from orchestrator
const AGENT_ID = "6981b819123261565549465a"

// TypeScript interfaces from actual_test_response
interface AgentResult {
  answer: string
  sources: any[]
  confidence: number
  follow_up_suggestions: string[]
}

interface ChatMessage {
  id: string
  role: 'user' | 'agent'
  content: string
  timestamp: Date
  sources?: any[]
  confidence?: number
  followUpSuggestions?: string[]
}

// Suggested starter questions
const SUGGESTED_QUESTIONS = [
  "How do I reset my password?",
  "What are your business hours?",
  "How can I track my order?",
  "What is your return policy?"
]

// TypingIndicator component - defined outside to prevent re-creation
function TypingIndicator() {
  return (
    <div className="flex items-start space-x-3 mb-4">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
        <Bot className="w-5 h-5 text-blue-600" />
      </div>
      <div className="flex-1 max-w-[70%]">
        <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-4 py-3">
          <div className="flex space-x-1">
            <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
            <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
          </div>
        </div>
      </div>
    </div>
  )
}

// UserMessage component
function UserMessage({ message }: { message: ChatMessage }) {
  return (
    <div className="flex items-start space-x-3 mb-4 justify-end">
      <div className="flex-1 max-w-[70%] text-right">
        <div className="bg-blue-600 text-white rounded-2xl rounded-tr-sm px-4 py-3 inline-block text-left">
          <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
        </div>
        <p className="text-xs text-gray-400 mt-1">
          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-600 flex items-center justify-center">
        <User className="w-5 h-5 text-white" />
      </div>
    </div>
  )
}

// AgentMessage component
function AgentMessage({ message }: { message: ChatMessage }) {
  return (
    <div className="flex items-start space-x-3 mb-4">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center">
        <Bot className="w-5 h-5 text-blue-600" />
      </div>
      <div className="flex-1 max-w-[70%]">
        <div className="bg-gray-100 rounded-2xl rounded-tl-sm px-4 py-3">
          <p className="text-sm text-gray-800 break-words whitespace-pre-wrap">{message.content}</p>

          {message.confidence !== undefined && message.confidence > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-200">
              <div className="flex items-center space-x-2">
                <span className="text-xs text-gray-500">Confidence:</span>
                <Badge variant={message.confidence > 0.7 ? "default" : "secondary"} className="text-xs">
                  {(message.confidence * 100).toFixed(0)}%
                </Badge>
              </div>
            </div>
          )}

          {message.sources && message.sources.length > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-200">
              <p className="text-xs text-gray-500 mb-1">Sources:</p>
              <div className="space-y-1">
                {message.sources.map((source, i) => (
                  <p key={i} className="text-xs text-gray-600">
                    {typeof source === 'string' ? source : JSON.stringify(source)}
                  </p>
                ))}
              </div>
            </div>
          )}

          {message.followUpSuggestions && message.followUpSuggestions.length > 0 && (
            <div className="mt-3 pt-3 border-t border-gray-200">
              <p className="text-xs text-gray-500 mb-2">You might also ask:</p>
              <div className="space-y-1">
                {message.followUpSuggestions.map((suggestion, i) => (
                  <p key={i} className="text-xs text-blue-600">
                    {suggestion}
                  </p>
                ))}
              </div>
            </div>
          )}
        </div>
        <p className="text-xs text-gray-400 mt-1">
          {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  )
}

export default function Home() {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [sessionId] = useState(() => `session-${Date.now()}`)
  const scrollAreaRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]')
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight
      }
    }
  }, [messages, loading])

  // Add welcome message on mount
  useEffect(() => {
    const welcomeMessage: ChatMessage = {
      id: 'welcome',
      role: 'agent',
      content: 'Hello! I\'m your AI support assistant. I can help answer your questions using our knowledge base. How can I assist you today?',
      timestamp: new Date(),
      sources: [],
      confidence: 1.0,
      followUpSuggestions: []
    }
    setMessages([welcomeMessage])
  }, [])

  const handleSendMessage = async (messageText: string) => {
    if (!messageText.trim() || loading) return

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      content: messageText.trim(),
      timestamp: new Date()
    }

    setMessages(prev => [...prev, userMessage])
    setInput('')
    setLoading(true)

    try {
      const result = await callAIAgent(messageText.trim(), AGENT_ID, { session_id: sessionId })

      if (result.success && result.response.status === 'success') {
        const agentData = result.response.result as AgentResult

        const agentMessage: ChatMessage = {
          id: `agent-${Date.now()}`,
          role: 'agent',
          content: agentData.answer || 'I received your question but couldn\'t generate a response.',
          timestamp: new Date(),
          sources: agentData.sources || [],
          confidence: agentData.confidence,
          followUpSuggestions: agentData.follow_up_suggestions || []
        }

        setMessages(prev => [...prev, agentMessage])
      } else if (result.success && result.response.status === 'error') {
        // Handle error status from agent
        const agentData = result.response.result as AgentResult

        const agentMessage: ChatMessage = {
          id: `agent-${Date.now()}`,
          role: 'agent',
          content: agentData.answer || 'I encountered an issue processing your request.',
          timestamp: new Date(),
          sources: agentData.sources || [],
          confidence: agentData.confidence || 0,
          followUpSuggestions: agentData.follow_up_suggestions || []
        }

        setMessages(prev => [...prev, agentMessage])
      } else {
        const errorMessage: ChatMessage = {
          id: `agent-${Date.now()}`,
          role: 'agent',
          content: 'I apologize, but I encountered a technical issue. Please try again.',
          timestamp: new Date()
        }

        setMessages(prev => [...prev, errorMessage])
      }
    } catch (error) {
      const errorMessage: ChatMessage = {
        id: `agent-${Date.now()}`,
        role: 'agent',
        content: 'I apologize, but I encountered a network error. Please check your connection and try again.',
        timestamp: new Date()
      }

      setMessages(prev => [...prev, errorMessage])
    } finally {
      setLoading(false)
      inputRef.current?.focus()
    }
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    handleSendMessage(input)
  }

  const handleSuggestedQuestion = (question: string) => {
    handleSendMessage(question)
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-blue-50">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center">
                <MessageSquare className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Customer Support</h1>
                <p className="text-sm text-gray-500">AI-Powered Assistant</p>
              </div>
            </div>
            <div className="flex items-center space-x-2">
              <CheckCircle2 className="w-4 h-4 text-green-500" />
              <Badge variant="secondary" className="bg-green-50 text-green-700 border-green-200">
                Online
              </Badge>
            </div>
          </div>
        </div>
      </div>

      {/* Main Chat Container */}
      <div className="max-w-4xl mx-auto px-4 py-6 h-[calc(100vh-180px)]">
        <Card className="h-full flex flex-col shadow-lg">
          {/* Chat Messages Area */}
          <ScrollArea className="flex-1 p-6" ref={scrollAreaRef}>
            <div className="space-y-4">
              {messages.map((message) => (
                message.role === 'user' ? (
                  <UserMessage key={message.id} message={message} />
                ) : (
                  <AgentMessage key={message.id} message={message} />
                )
              ))}

              {loading && <TypingIndicator />}

              {/* Suggested Questions - Show only at start */}
              {messages.length === 1 && !loading && (
                <div className="mt-6 mb-4">
                  <p className="text-sm text-gray-500 mb-3 text-center">Quick questions to get started:</p>
                  <div className="flex flex-wrap gap-2 justify-center">
                    {SUGGESTED_QUESTIONS.map((question, i) => (
                      <Button
                        key={i}
                        variant="outline"
                        size="sm"
                        onClick={() => handleSuggestedQuestion(question)}
                        className="text-xs bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 transition-colors"
                      >
                        {question}
                      </Button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </ScrollArea>

          <Separator />

          {/* Input Area */}
          <div className="p-4 bg-gray-50">
            {messages.length > 1 && (
              <div className="mb-2 flex items-center space-x-2 text-xs text-gray-500">
                <CheckCircle2 className="w-3 h-3 text-blue-500" />
                <span>Conversation context is maintained across messages</span>
              </div>
            )}
            <form onSubmit={handleSubmit} className="flex space-x-2">
              <div className="flex-1 relative">
                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => {
                    if (e.target.value.length <= 500) {
                      setInput(e.target.value)
                    }
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask a question..."
                  disabled={loading}
                  rows={1}
                  className="w-full px-4 py-3 pr-16 rounded-lg border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none overflow-hidden disabled:bg-gray-100 disabled:cursor-not-allowed text-sm"
                  style={{
                    minHeight: '48px',
                    maxHeight: '120px',
                    height: 'auto'
                  }}
                  onInput={(e) => {
                    const target = e.target as HTMLTextAreaElement
                    target.style.height = 'auto'
                    target.style.height = Math.min(target.scrollHeight, 120) + 'px'
                  }}
                />
                <span className="absolute right-3 bottom-3 text-xs text-gray-400">
                  {input.length}/500
                </span>
              </div>
              <Button
                type="submit"
                disabled={!input.trim() || loading}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 h-12 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <Send className="w-5 h-5" />
                )}
              </Button>
            </form>
            <p className="mt-2 text-xs text-gray-400 text-center">
              Press Enter to send, Shift+Enter for new line
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}
