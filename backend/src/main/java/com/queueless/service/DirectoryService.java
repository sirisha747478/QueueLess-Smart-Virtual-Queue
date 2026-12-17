package com.queueless.service;

import com.queueless.dto.response.LobbyBoardDTO;
import com.queueless.dto.response.ServiceCentreDTO;

import java.util.List;

public interface DirectoryService {

    List<ServiceCentreDTO> listServiceCentres(boolean includeInactive);

    LobbyBoardDTO buildLobbyBoard();

    String getPostgreSqlSchema();
}
