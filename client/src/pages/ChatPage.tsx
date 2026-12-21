import React from 'react';
import { useMatchContext } from '../context/MatchContext';
import { Scoreboard } from '../components/Scoreboard';
import { FanChatPanel } from '../components/FanChatPanel';

export const ChatPage: React.FC = () => {
  const { match, scoreboard, chatMessages, isLoading, appendChatMessage } = useMatchContext();

  return (
    <div className="space-y-5">
      <Scoreboard match={match} scoreboard={scoreboard} isLoading={isLoading} compact />
      <FanChatPanel
        matchId="demo"
        messages={chatMessages}
        onSent={appendChatMessage}
        heightClass="h-[520px]"
      />
    </div>
  );
};

