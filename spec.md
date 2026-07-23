# Architectural Specification: Co-op Browser Game Platform

## Feature 1: Multi-tenant Database Isolation & RLS Security
System architecture mandates shared database and schema with strict Row Level Security (RLS) policies.

```gherkin
Feature: Row Level Security Isolation

  Scenario: Anonymous user automatically gets a profile created
    Given a new client connects without authentication cookies
    When Supabase Auth executes signInAnonymously()
    Then a record is inserted into auth.users with raw_app_meta_data.is_anonymous = true
    And the trigger handle_new_user executes automatically
    And a corresponding record exists in public.profiles with is_anonymous = true and username starting with "Guest_"

  Scenario: User profile update restriction
    Given User A with id "user-a-uuid" and User B with id "user-b-uuid"
    When User B sends an UPDATE request to public.profiles targeting id "user-a-uuid"
    Then Postgres RLS blocks the update query with a policy violation error

  Scenario: Lobby modification restricted to leader
    Given a lobby with leader_id "user-a-uuid" and member "user-b-uuid"
    When User B sends an UPDATE request to public.lobbies setting game_id = "quantum-maze"
    Then Postgres RLS rejects the UPDATE for user_id "user-b-uuid"
    When User A sends the same UPDATE request
    Then Postgres RLS permits the UPDATE and modifies game_id to "quantum-maze"
```

## Feature 2: Shadow Email Authentication Conversion
Allows seamless upgrade from guest session to permanent account with username & password only.

```gherkin
Feature: Shadow Email Registration

  Scenario: Conversion from anonymous to permanent user
    Given an active anonymous session with username "Guest_12345"
    When the user submits username "ProGamer99" and password "Secret123!" to /api/auth/shadow-register
    Then the system verifies "ProGamer99" is not taken in public.profiles
    And constructs shadow email "user_ProGamer99@internal.app.local"
    And updates Supabase auth user with email and password without confirmation requirement
    And updates public.profiles setting username = "ProGamer99" and is_anonymous = false
```

## Feature 3: Realtime Lobby & Member Synchronization

```gherkin
Feature: Realtime Lobby State & PostMessage Bridge

  Scenario: Leader selects game and broadcasts to members
    Given a lobby containing Leader A and Member B subscribed to Postgres Changes on lobbies
    When Leader A updates lobbies.game_id to "quantum-maze"
    Then Supabase Realtime emits a Postgres Change event to Member B
    And Member B's UI dynamically mounts the iframe pointing to "/games/quantum-maze"

  Scenario: Iframe postMessage to Supabase Broadcast bridge
    Given Player A inside game iframe sends postMessage BROADCAST_REQ with action "move_right"
    When GameWrapper validates event.origin matches platform domain
    Then GameWrapper relays the message to Supabase Broadcast channel "room:<lobby_id>"
    And Player B receives Supabase Broadcast event "peer_action"
    And Player B's GameWrapper posts message PEER_ACTION to Player B's game iframe via postMessage
```

## Feature 4: Sandboxed Game Iframe, PostMessage Bridge & Coop SDK

```gherkin
Feature: Sandboxed Game Iframe & Coop SDK Contract

  Scenario: Game SDK initialization handshake
    Given GameWrapper renders iframe with sandbox="allow-scripts allow-same-origin"
    When game script executes CoopSDK.init(callback)
    Then CoopSDK posts message { type: 'game_event', action: 'READY_TO_PLAY' } to window.parent
    And GameWrapper intercepts READY_TO_PLAY event
    And GameWrapper responds with postMessage { type: 'platform_event', action: 'INIT_SESSION', payload: { players, local_id, is_leader } }
    And CoopSDK invokes registered INIT_SESSION callback with players list and role assignment

  Scenario: Peer action broadcast via SDK
    Given Player 1 calls CoopSDK.broadcast('PLAYER_MOVE', { x: 10, y: 20 })
    When CoopSDK emits BROADCAST_REQ to parent window
    Then GameWrapper forwards payload to Supabase Realtime channel `room:<lobby_id>` with event `peer_action`
    And Player 2 GameWrapper receives Supabase broadcast and forwards PEER_ACTION message to child iframe
    And Player 2 CoopSDK triggers registered 'PEER_ACTION' event handler with sender_id and movement data

  Scenario: Leader state commitment for authority synchronization
    Given Leader calls CoopSDK.commitState({ score: 100, health: 80 })
    When CoopSDK sends COMMIT_STATE message to parent window
    Then GameWrapper verifies is_leader is true
    And GameWrapper sends Supabase Broadcast `network_state` with state object and server timestamp
    And non-leader clients receive NETWORK_STATE and update their local game state representation

  Scenario: Session termination and cleanup
    Given game completes co-op puzzle or round
    When game script calls CoopSDK.endSession({ status: 'completed', score: 1500 })
    Then CoopSDK posts SESSION_END message to parent window
    And GameWrapper triggers optional onSessionEnd callback to notify parent application UI
```
